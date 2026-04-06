const net = require('net');

// Source RCON Protocol
// Packet: [4-byte LE size][4-byte LE id][4-byte LE type][body ASCII][0x00][0x00]
const SERVERDATA_AUTH = 3;
const SERVERDATA_AUTH_RESPONSE = 2;
const SERVERDATA_EXECCOMMAND = 2;
const SERVERDATA_RESPONSE_VALUE = 0;

class RconClient {
  constructor(host, port, password) {
    this.host = host;
    this.port = port;
    this.password = password;
    this.socket = null;
    this.connected = false;
    this.authenticated = false;
    this.requestId = 0;
    this.pendingRequests = new Map();
    this.buffer = Buffer.alloc(0);
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = new net.Socket();
      this.socket.setTimeout(5000);

      this.socket.on('connect', () => {
        this.connected = true;
        this.socket.setTimeout(0);
        // Authenticate
        this._sendAuth()
          .then(resolve)
          .catch(reject);
      });

      this.socket.on('data', (data) => this._onData(data));

      this.socket.on('error', (err) => {
        this.connected = false;
        this.authenticated = false;
        reject(err);
      });

      this.socket.on('close', () => {
        this.connected = false;
        this.authenticated = false;
        // Reject all pending requests
        for (const [id, handler] of this.pendingRequests) {
          handler.reject(new Error('Connection closed'));
        }
        this.pendingRequests.clear();
      });

      this.socket.on('timeout', () => {
        reject(new Error('Connection timed out'));
        this.socket.destroy();
      });

      this.socket.connect(this.port, this.host);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
    this.connected = false;
    this.authenticated = false;
  }

  isConnected() {
    return this.connected && this.authenticated;
  }

  exec(command) {
    return new Promise((resolve, reject) => {
      if (!this.isConnected()) {
        return reject(new Error('Not connected'));
      }

      const id = ++this.requestId;
      const packet = this._buildPacket(id, SERVERDATA_EXECCOMMAND, command);

      // Set timeout for response
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error('Command timed out'));
      }, 10000);

      this.pendingRequests.set(id, {
        resolve: (data) => {
          clearTimeout(timeout);
          resolve(data);
        },
        reject: (err) => {
          clearTimeout(timeout);
          reject(err);
        },
        response: ''
      });

      this.socket.write(packet);

      // Send an empty RESPONSE_VALUE packet to detect end of multi-packet response
      const endId = id + 1;
      this.requestId = endId;
      const endPacket = this._buildPacket(endId, SERVERDATA_RESPONSE_VALUE, '');
      this.socket.write(endPacket);
    });
  }

  _sendAuth() {
    return new Promise((resolve, reject) => {
      const id = ++this.requestId;
      const packet = this._buildPacket(id, SERVERDATA_AUTH, this.password);

      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error('Auth timed out'));
      }, 5000);

      this.pendingRequests.set(id, {
        resolve: () => {
          clearTimeout(timeout);
          this.authenticated = true;
          resolve();
        },
        reject: (err) => {
          clearTimeout(timeout);
          reject(err);
        },
        isAuth: true
      });

      this.socket.write(packet);
    });
  }

  _buildPacket(id, type, body) {
    const bodyBuf = Buffer.from(body, 'ascii');
    const size = 4 + 4 + bodyBuf.length + 2; // id + type + body + 2 null bytes
    const packet = Buffer.alloc(4 + size);
    packet.writeInt32LE(size, 0);
    packet.writeInt32LE(id, 4);
    packet.writeInt32LE(type, 8);
    bodyBuf.copy(packet, 12);
    packet.writeInt16LE(0, 12 + bodyBuf.length); // 2 null bytes
    return packet;
  }

  _onData(data) {
    this.buffer = Buffer.concat([this.buffer, data]);
    this._processBuffer();
  }

  _processBuffer() {
    while (this.buffer.length >= 4) {
      const size = this.buffer.readInt32LE(0);
      const totalPacketLength = 4 + size;

      if (this.buffer.length < totalPacketLength) {
        break; // Wait for more data
      }

      const id = this.buffer.readInt32LE(4);
      const type = this.buffer.readInt32LE(8);
      const body = this.buffer.toString('ascii', 12, 12 + size - 10);

      this.buffer = this.buffer.slice(totalPacketLength);

      this._handlePacket(id, type, body);
    }
  }

  _handlePacket(id, type, body) {
    // Auth response
    if (type === SERVERDATA_AUTH_RESPONSE) {
      const handler = this.pendingRequests.get(id);
      if (handler) {
        this.pendingRequests.delete(id);
        if (id === -1) {
          handler.reject(new Error('Authentication failed - wrong RCON password'));
        } else {
          handler.resolve();
        }
      }
      return;
    }

    // Command response - check if this is the end marker
    if (type === SERVERDATA_RESPONSE_VALUE) {
      // Check if any pending request matches id-1 (the original command)
      const commandId = id - 1;
      const handler = this.pendingRequests.get(commandId);

      if (handler && !handler.isAuth) {
        // This is the end-of-response marker
        this.pendingRequests.delete(commandId);
        handler.resolve(handler.response);
        return;
      }

      // Otherwise accumulate response for the command
      for (const [reqId, handler] of this.pendingRequests) {
        if (!handler.isAuth && id === reqId) {
          handler.response += body;
          return;
        }
      }
    }
  }
}

module.exports = RconClient;

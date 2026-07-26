const net = require('net');

// Source RCON Protocol
// Packet: [4-byte LE size][4-byte LE id][4-byte LE type][body UTF-8][0x00][0x00]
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
      // CS2 can be slow to accept the TCP connection while the map is still
      // loading on a fresh start — give it room.
      this.socket.setTimeout(15000);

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
    // Drop any partial packet so a reconnect on this client starts clean
    // instead of re-parsing stale bytes.
    this.buffer = Buffer.alloc(0);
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

      // Resolve after collecting response packets, with a settle delay
      let settleTimer = null;
      const timeout = setTimeout(() => {
        const handler = this.pendingRequests.get(id);
        this.pendingRequests.delete(id);
        if (handler) {
          resolve(handler.response || '');
        }
      }, 5000);

      this.pendingRequests.set(id, {
        resolve: (data) => {
          clearTimeout(timeout);
          if (settleTimer) clearTimeout(settleTimer);
          resolve(data);
        },
        reject: (err) => {
          clearTimeout(timeout);
          if (settleTimer) clearTimeout(settleTimer);
          reject(err);
        },
        response: '',
        // Called when a response packet arrives — reset the settle timer
        settle: () => {
          if (settleTimer) clearTimeout(settleTimer);
          settleTimer = setTimeout(() => {
            const handler = this.pendingRequests.get(id);
            if (handler) {
              this.pendingRequests.delete(id);
              clearTimeout(timeout);
              resolve(handler.response);
            }
          }, 300);
        }
      });

      this.socket.write(packet);
    });
  }

  _sendAuth() {
    return new Promise((resolve, reject) => {
      const id = ++this.requestId;
      const packet = this._buildPacket(id, SERVERDATA_AUTH, this.password);

      // CS2 frequently takes >5s to process the first auth. It also silently
      // drops the connection on a bad password instead of replying with the
      // standard id=-1 rejection — so "timeout" usually means wrong password.
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error('Auth timed out after 15s — most likely the RCON password is wrong. Less commonly: server is still loading the map or was launched without -usercon.'));
      }, 15000);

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
    // utf8, matching the decode in _processBuffer — 'ascii' silently mangled
    // non-ASCII characters (accented team names etc.) to their low byte.
    const bodyBuf = Buffer.from(body, 'utf8');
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
      // size covers id + type + body + 2 null bytes, so 10 is the minimum;
      // anything huge means the peer isn't speaking RCON. Without this check
      // a negative size made slice() a no-op below and this loop spun
      // forever, hanging the main process on one bad packet.
      if (size < 10 || size > 1 << 20) {
        this.disconnect();
        return;
      }
      const totalPacketLength = 4 + size;

      if (this.buffer.length < totalPacketLength) {
        break;
      }

      const id = this.buffer.readInt32LE(4);
      const type = this.buffer.readInt32LE(8);
      const body = this.buffer.toString('utf8', 12, 12 + size - 10);

      this.buffer = this.buffer.slice(totalPacketLength);

      this._handlePacket(id, type, body);
    }
  }

  _handlePacket(id, type, body) {
    // Auth response
    if (type === SERVERDATA_AUTH_RESPONSE) {
      if (id === -1) {
        for (const [reqId, handler] of this.pendingRequests) {
          if (handler.isAuth) {
            this.pendingRequests.delete(reqId);
            handler.reject(new Error('Authentication failed - wrong RCON password'));
            return;
          }
        }
      } else {
        const handler = this.pendingRequests.get(id);
        if (handler) {
          this.pendingRequests.delete(id);
          handler.resolve();
        }
      }
      return;
    }

    // Command response
    if (type === SERVERDATA_RESPONSE_VALUE) {
      const handler = this.pendingRequests.get(id);
      if (handler && !handler.isAuth) {
        handler.response += body;
        // Use settle timer — resolve once no more packets arrive for 300ms
        if (handler.settle) {
          handler.settle();
        }
        return;
      }
    }
  }
}

module.exports = RconClient;

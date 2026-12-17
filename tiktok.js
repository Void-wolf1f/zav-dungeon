let WebcastPushConnection = null;
try {
  ({ WebcastPushConnection } = require('tiktok-live-connector'));
} catch (_) {
  WebcastPushConnection = null;
}

class TikTokBridge {
  constructor(onEvent) {
    this.onEvent = onEvent;
    this.conn = null;
    this.username = '';
    this.connected = false;
    this.viewerCount = 0;
    this.likeCount = 0;
    this.lastError = '';
  }

  getStatus() {
    return {
      username: this.username,
      connected: this.connected,
      viewerCount: this.viewerCount,
      likeCount: this.likeCount,
      lastError: this.lastError,
      sdkAvailable: Boolean(WebcastPushConnection)
    };
  }

  async connect(rawUsername) {
    const clean = String(rawUsername || '').trim().replace(/^@+/, '');
    if (!clean) {
      throw new Error('Username TikTok tidak boleh kosong');
    }
    await this.disconnect();

    this.username = clean;
    this.lastError = '';

    if (!WebcastPushConnection) {
      this.lastError = 'tiktok-live-connector belum terinstall (jalankan npm install)';
      this.emitStatus();
      return this.getStatus();
    }

    const conn = new WebcastPushConnection(clean, {
      enableExtendedGiftInfo: true,
      processInitialData: true
    });
    this.conn = conn;

    conn.on('roomUser', (data) => {
      if (typeof data?.viewerCount === 'number') {
        this.viewerCount = data.viewerCount;
        this.emitStatus();
      }
    });

    // Viewer bergabung ke Live -> kirim profil & avatar untuk NPC AI
    conn.on('member', (data) => {
      this.onEvent({
        type: 'member',
        user: data?.uniqueId || data?.nickname || 'viewer',
        nickname: data?.nickname || data?.uniqueId || 'viewer',
        avatar: data?.profilePictureUrl || ''
      });
    });

    conn.on('like', (data) => {
      if (typeof data?.totalLikeCount === 'number') {
        this.likeCount = data.totalLikeCount;
      } else {
        this.likeCount += Number(data?.likeCount || 1);
      }
      this.onEvent({
        type: 'like',
        user: data?.uniqueId || data?.nickname || 'viewer',
        nickname: data?.nickname || data?.uniqueId || 'viewer',
        avatar: data?.profilePictureUrl || '',
        count: Number(data?.likeCount || 1)
      });
    });

    const emitSocialEvent = (type, data) => {
      const user = data?.uniqueId || data?.user?.uniqueId || data?.nickname || data?.user?.nickname || 'viewer';
      this.onEvent({
        type,
        user,
        nickname: data?.nickname || data?.user?.nickname || user,
        avatar: data?.profilePictureUrl || data?.user?.profilePictureUrl || ''
      });
    };

    // These custom events are emitted from the connector's social messages.
    conn.on('follow', (data) => emitSocialEvent('follow', data));
    conn.on('share', (data) => emitSocialEvent('share', data));

    conn.on('chat', (data) => {
      this.onEvent({
        type: 'chat',
        user: data?.uniqueId || data?.nickname || 'viewer',
        nickname: data?.nickname || data?.uniqueId || 'viewer',
        avatar: data?.profilePictureUrl || '',
        text: data?.comment || ''
      });
    });

    conn.on('gift', (data) => {
      if (data?.giftType === 1 && !data?.repeatEnd) return;
      this.onEvent({
        type: 'gift',
        user: data?.uniqueId || data?.nickname || 'viewer',
        nickname: data?.nickname || data?.uniqueId || 'viewer',
        avatar: data?.profilePictureUrl || '',
        giftId: data?.giftId,
        giftName: data?.giftName || `Gift #${data?.giftId || ''}`,
        repeatCount: Number(data?.repeatCount || 1),
        diamondCount: Number(data?.diamondCount || 0),
        giftPictureUrl: data?.giftPictureUrl || data?.gift?.icon?.url_list?.[0] || ''
      });
    });

    conn.on('disconnected', () => {
      if (this.conn !== conn) return;
      this.connected = false;
      this.emitStatus();
    });

    conn.on('streamEnd', () => {
      if (this.conn !== conn) return;
      this.connected = false;
      this.lastError = 'Siaran TikTok telah berakhir.';
      this.emitStatus();
    });

    conn.on('error', (err) => {
      if (this.conn !== conn) return;
      this.lastError = err?.message || 'Koneksi TikTok terputus';
      this.emitStatus();
    });

    try {
      await conn.connect();
      this.connected = true;
      this.lastError = '';
    } catch (err) {
      this.connected = false;
      this.lastError = err?.message || 'Gagal konek ke TikTok Live';
    }
    this.emitStatus();
    return this.getStatus();
  }

  async disconnect() {
    if (this.conn) {
      try {
        this.conn.disconnect();
      } catch (_) {}
      this.conn = null;
    }
    this.connected = false;
    this.emitStatus();
  }

  emitStatus() {
    this.onEvent({ type: 'status', status: this.getStatus() });
  }
}

module.exports = TikTokBridge;

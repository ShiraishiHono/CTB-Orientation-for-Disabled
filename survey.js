const store = require('../../services/local-store');

function call(name, opts = {}) {
  return new Promise((resolve, reject) => {
    wx[name]({
      ...opts,
      success: resolve,
      fail: e => reject(new Error((e && e.errMsg) || '操作失败'))
    });
  });
}

function fmt(t) {
  const d = new Date(t);
  return isNaN(d.getTime())
    ? '时间未知'
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

Page({
  data: {
    name: '',
    tab: 'standard',
    latitude: 39.9042,
    longitude: 116.4074,
    pin: null,
    accuracy: null,
    recording: false,
    trackStatus: '尚未开始记录',
    markers: [],
    polyline: [],
    types: store.defaults,
    customTypes: [],
    selectedType: '',
    side: '未选择',
    sides: ['东侧', '南侧', '西侧', '北侧', '其他'],
    note: '',
    photos: [],
    records: [],
    shownRecords: [],
    typeFilters: [],
    filterOptions: [],
    mineOnly: false,
    detail: null,
    saving: false,
    error: ''
  },

  onLoad(opts) {
    this._alive = true;
    this._initialCentered = false;
    this._editId = null;
    this._app = getApp();

    if (!this._app.globalData.name) {
      wx.reLaunch({ url: '/pages/entry/entry' });
      return;
    }

    this.setData({ name: this._app.globalData.name });
    this.refreshLocal();
    this._onTrack = state => this.updateTrack(state);
    this._app.observe(this._onTrack);

    if (opts.start === '1') {
      this._app.startTracking();
    }
  },

  onShow() {
    this._alive = true;
    if (this._app && this._onTrack) {
      this._app.observe(this._onTrack);
    }
  },

  onHide() {
    if (this._app && this._onTrack) {
      this._app.unobserve(this._onTrack);
    }
  },

  onUnload() {
    this._alive = false;
    if (this._app && this._onTrack) {
      this._app.unobserve(this._onTrack);
    }
    if (this._app) {
      this._app.stopTracking('已离开调查页面，位置记录已停止。');
    }
  },

  notify(message) {
    wx.showToast({
      title: message || '操作失败',
      icon: 'none',
      duration: 3000
    });
  },

  updateTrack(s) {
    if (!this._alive) return;

    const d = {
      recording: s.recording,
      trackStatus: s.status,
      polyline: s.segments
        .filter(x => x.points.length > 1)
        .map(x => ({
          points: x.points.map(p => ({
            latitude: p.latitude,
            longitude: p.longitude
          })),
          color: '#3abb88',
          width: 5
        }))
    };

    if (s.position && !this.data.pin) {
      d.pin = {
        latitude: s.position.latitude,
        longitude: s.position.longitude
      };
      d.accuracy = s.position.accuracy;
    }

    if (s.position && !this._initialCentered) {
      d.latitude = s.position.latitude;
      d.longitude = s.position.longitude;
      this._initialCentered = true;
    }

    this.setData(d, () => this.renderMap());
  },

  startTracking() {
    this._app.startTracking();
  },

  stopTracking() {
    this._app.stopTracking('已由本人停止位置记录。');
  },

  leave() {
    this._app.stopTracking('已退出调查，位置记录已停止。');
    this._app.globalData.name = '';
    wx.reLaunch({ url: '/pages/entry/entry' });
  },

  async deleteLocal() {
    try {
      const answer = await call('showModal', {
        title: '清除本机数据？',
        content: '将删除本设备此测试版保存的所有障碍记录、自定义类型、照片和轨迹，不可恢复。此操作不影响其他设备。',
        confirmText: '确认清除',
        confirmColor: '#c83930'
      });

      if (!answer.confirm) return;

      this._app.stopTracking('数据已清除，位置记录已停止。');

      const keys = wx
        .getStorageInfoSync()
        .keys.filter(k => k === store.KEY || k.startsWith('survey_track_'));

      for (const key of keys) {
        wx.removeStorageSync(key);
      }

      this._app.globalData.segments = [];
      this._app.globalData.position = null;
      this._editId = null;

      this.setData({
        pin: null,
        accuracy: null,
        selectedType: '',
        side: '未选择',
        note: '',
        photos: [],
        typeFilters: [],
        mineOnly: false,
        detail: null,
        polyline: []
      });

      this.refreshLocal();
      this.notify('本机数据已清除');
    } catch (e) {
      this.refreshLocal();
      this.notify('清除未完成，请检查设备存储');
    }
  },

  async locate() {
    try {
      const p = await call('getLocation', {
        type: 'gcj02',
        isHighAccuracy: true
      });
      this.setPin(p, p.accuracy);
      this.setData({
        latitude: p.latitude,
        longitude: p.longitude
      });
      this._initialCentered = true;
    } catch (e) {
      this.notify('定位失败，请检查微信定位权限');
    }
  },

  setPin(p, accuracy) {
    if (!store.validPosition(p)) return;
    this._editId = null;
    this.setData(
      {
        pin: {
          latitude: p.latitude,
          longitude: p.longitude
        },
        accuracy: Number.isFinite(accuracy) ? accuracy : null
      },
      () => this.renderMap()
    );
  },

  mapTap(e) {
    this.setPin(e.detail, null);
  },

  move(e) {
    if (!this.data.pin) {
      this.notify('请先定位或点击地图选择位置');
      return;
    }

    const p = { ...this.data.pin };
    const d = e.currentTarget.dataset.direction;
    const step = 0.000008983;
    const cos = Math.cos((p.latitude * Math.PI) / 180);

    if ((d === 'e' || d === 'w') && Math.abs(cos) < 0.01) {
      this.notify('当前位置不支持东西微调');
      return;
    }

    if (d === 'n') p.latitude += step;
    if (d === 's') p.latitude -= step;
    if (d === 'e') p.longitude += step / cos;
    if (d === 'w') p.longitude -= step / cos;

    if (!store.validPosition(p)) {
      this.notify('已到坐标边界');
      return;
    }

    this.setPin(p, null);
    this.setData({
      latitude: p.latitude,
      longitude: p.longitude
    });
  },

  refreshLocal() {
    try {
      const s = store.read();
      this._records = s.points;
      const records = s.points.map(p => {
        const { photos, ...summary } = p;
        return {
          ...summary,
          photoCount: Array.isArray(photos) ? photos.length : 0
        };
      });
      this.setData(
        {
          records,
          customTypes: s.customTypes,
          error: ''
        },
        () => this.applyFilters()
      );
    } catch (e) {
      this.setData({ error: e.message });
    }
  },

  applyFilters() {
    const selected = this.data.typeFilters;
    const list = this.data.records
      .filter(
        p =>
          (selected.length === 0 || selected.includes(p.type)) &&
          (!this.data.mineOnly || p.author === this.data.name)
      )
      .map(p => ({
        ...p,
        displayTime: fmt(p.createdAt)
      }));

    const names = Array.from(
      new Set([
        ...this.data.types,
        ...this.data.customTypes,
        ...this.data.records.map(p => p.type)
      ])
    );

    const filterOptions = names.map(name => ({
      name,
      checked: selected.includes(name)
    }));

    this.setData(
      {
        shownRecords: list,
        filterOptions
      },
      () => this.renderMap()
    );
  },

  renderMap() {
    let list =
      this.data.tab === 'recorded' ? this.data.shownRecords : this.data.records;
    this._markerPoints = list;

    const markers = list.map((p, i) => ({
      id: 1000 + i,
      latitude: p.latitude,
      longitude: p.longitude,
      iconPath: '/assets/point.png',
      width: 30,
      height: 40,
      callout: {
        content: p.type,
        display: 'BYCLICK'
      }
    }));

    if (this.data.pin) {
      markers.push({
        id: 1,
        latitude: this.data.pin.latitude,
        longitude: this.data.pin.longitude,
        iconPath: '/assets/pin.png',
        width: 32,
        height: 43,
        callout: {
          content: '待记录位置',
          display: 'ALWAYS'
        }
      });
    }

    this.setData({ markers });
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this._editId = null;
    this.setData(
      {
        tab,
        selectedType: '',
        detail: null
      },
      () => this.renderMap()
    );
  },

  chooseType(e) {
    this._editId = null;
    this.setData({ selectedType: e.currentTarget.dataset.value });
  },

  setSide(e) {
    this.setData({ side: e.currentTarget.dataset.value });
  },

  noteInput(e) {
    this.setData({ note: e.detail.value });
  },

  async addCustom() {
    if (this._customPending) return;
    if (!this.data.pin) {
      this.notify('请先选择要记录的位置');
      return;
    }

    this._customPending = true;
    try {
      const r = await call('showModal', {
        title: '自定义障碍物',
        editable: true,
        placeholderText: '请输入你看到的障碍',
        confirmText: '确认'
      });

      if (!r.confirm) return;

      const name = (r.content || '').trim();
      if (!name) {
        this.notify('请输入你看到的障碍');
        return;
      }
      if (name.length > 24) {
        this.notify('障碍名称最多 24 字');
        return;
      }
      if (
        store.defaults.includes(name) ||
        this.data.customTypes.includes(name)
      ) {
        this.notify('该障碍类型已存在，请直接选择');
        return;
      }

      const point = store.savePoint({
        position: this.data.pin,
        type: name,
        side: this.data.side,
        note: this.data.note,
        photos: this.data.photos,
        author: this.data.name,
        custom: true
      });

      this._editId = point.id;
      this.setData({ selectedType: name });
      this.refreshLocal();
      this.notify('已保存到本机');
    } catch (e) {
      this.notify(e.message);
    } finally {
      this._customPending = false;
    }
  },

  async addPhoto() {
    try {
      const count = 3 - this.data.photos.length;
      if (count <= 0) {
        throw new Error('最多选择 3 张照片');
      }

      const r = await call('chooseMedia', {
        count,
        mediaType: ['image'],
        sourceType: ['camera', 'album'],
        sizeType: ['compressed']
      });

      let photos = this.data.photos.slice();

      for (const f of r.tempFiles) {
        if (f.size > 200 * 1024) {
          throw new Error('本机测试版每张照片限 200KB，请压缩后选择');
        }

        const data = await new Promise((resolve, reject) => {
          wx.getFileSystemManager().readFile({
            filePath: f.tempFilePath,
            encoding: 'base64',
            success: x => resolve(x.data),
            fail: () => reject(new Error('照片读取失败'))
          });
        });

        if (data.length > 280000) {
          throw new Error('照片过大，请压缩到 200KB 以下');
        }

        const mime = data.startsWith('/9j/')
          ? 'jpeg'
          : data.startsWith('iVBORw0KGgo')
            ? 'png'
            : null;

        if (!mime) {
          throw new Error('仅支持 JPEG 或 PNG 照片');
        }

        photos.push('data:image/' + mime + ';base64,' + data);
      }

      this.setData({ photos });
    } catch (e) {
      this.notify(e.message);
    }
  },

  removePhoto(e) {
    const index = Number(e.currentTarget.dataset.index);
    this.setData({
      photos: this.data.photos.filter((_, i) => i !== index)
    });
  },

  save() {
    if (this.data.saving) return;
    this.setData({ saving: true });

    try {
      store.savePoint(
        {
          position: this.data.pin,
          type: this.data.selectedType,
          side: this.data.side,
          note: this.data.note,
          photos: this.data.photos,
          author: this.data.name,
          custom: this.data.tab === 'custom'
        },
        this._editId
      );

      this._editId = null;
      this.setData({
        selectedType: '',
        side: '未选择',
        note: '',
        photos: []
      });
      this.refreshLocal();
      this.notify('已保存到本机，尚未同步');
    } catch (e) {
      this.notify(e.message);
    } finally {
      this.setData({ saving: false });
    }
  },

  clearFilters() {
    this.setData(
      {
        typeFilters: [],
        mineOnly: false
      },
      () => this.applyFilters()
    );
  },

  toggleFilter(e) {
    const name = e.currentTarget.dataset.value;
    const a = this.data.typeFilters;
    this.setData(
      {
        typeFilters: a.includes(name)
          ? a.filter(x => x !== name)
          : a.concat(name)
      },
      () => this.applyFilters()
    );
  },

  toggleMine() {
    this.setData(
      { mineOnly: !this.data.mineOnly },
      () => this.applyFilters()
    );
  },

  showRecord(e) {
    const point = this.data.records.find(
      p => p.id === e.currentTarget.dataset.id
    );
    this.focusPoint(point);
  },

  markerTap(e) {
    let index = Number(e.detail.markerId) - 1000;
    if (index >= 0) {
      this.focusPoint((this._markerPoints || [])[index]);
    }
  },

  focusPoint(p) {
    if (!p) return;
    const full = (this._records || []).find(record => record.id === p.id) || p;
    this.setData({
      latitude: full.latitude,
      longitude: full.longitude,
      detail: {
        ...full,
        displayTime: fmt(full.createdAt)
      }
    });
    wx.pageScrollTo({
      scrollTop: 0,
      duration: 250
    });
  },

  closeDetail() {
    this.setData({ detail: null });
  }
});

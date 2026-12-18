Page({
  data: {
    name: '',
    consent: false
  },

  nameInput(e) {
    this.setData({ name: e.detail.value });
  },

  toggleConsent() {
    this.setData({ consent: !this.data.consent });
  },

  enter() {
    const name = this.data.name.trim();
    if (!name) {
      wx.showToast({ title: '请填写姓名', icon: 'none' });
      return;
    }

    if (!this.data.consent) {
      wx.showToast({ title: '请先阅读并同意位置记录', icon: 'none' });
      return;
    }

    const app = getApp();
    app.setParticipant(name);
    wx.redirectTo({
      url: '/pages/survey/survey?start=1',
      fail: () => wx.showToast({ title: '进入失败，请重试', icon: 'none' })
    });
  }
});
// For the tests: calls back with the length of every clip that really starts, whichever way it is played.
// quick = let each clip end at once, so that whole texts can be played through.
window._hear = (cb, quick) => {
  const play = HTMLMediaElement.prototype.play, start = AudioBufferSourceNode.prototype.start;
  HTMLMediaElement.prototype.play = async function () { await play.call(this); if (this.duration > .06) { cb(this.duration, 'element'); if (quick?.()) setTimeout(() => { if (this.duration) this.currentTime = this.duration; }, 20); } };
  AudioBufferSourceNode.prototype.start = function () { cb(this.buffer.duration, 'web'); if (quick?.()) setTimeout(() => { try { this.stop(); } catch { /* ended */ } }, 20); return start.call(this); };
  return () => { HTMLMediaElement.prototype.play = play; AudioBufferSourceNode.prototype.start = start; };
};

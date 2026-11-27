const trainer = document.createElement('script');
if (location.protocol === 'file:') {
  trainer.src = './offline/trainer.js';
} else {
  trainer.type = 'module';
  trainer.src = './js/app.js';
}
document.body.append(trainer);

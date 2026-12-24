// Runs once, after everything above it is defined.
readColors();
addEventListener('resize', resize); new ResizeObserver(resize).observe(cv);
new ResizeObserver(() => { cam.fast = 45; }).observe($('dock-area'));
newGame(today()); resize(); aimCamera(true); requestAnimationFrame(frame); // today's galaxy turns behind the title card
showTitle(); lbLoad(); // after the first galaxy is dealt: the boards are drawn against it

const message = document.getElementById('status-message');
const startButton = document.getElementById('start-button');

async function checkArSupport() {
  const supported = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar');

  if (supported) {
    message.textContent = 'AR is ready!';
  } else {
    message.textContent = 'AR is not available here. Open this link in Chrome on an ARCore-supported Android phone.';
    startButton.disabled = true;
  }
}

checkArSupport();
const homeScreen = document.getElementById('home-screen');
const setupScreen = document.getElementById('setup-screen');

function showSetup(show) {
  homeScreen.hidden = show;
  setupScreen.hidden = !show;
}

document.getElementById('next-button').addEventListener('click', () => showSetup(true));
document.getElementById('back-button').addEventListener('click', () => showSetup(false));

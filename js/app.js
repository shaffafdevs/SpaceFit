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

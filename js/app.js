const mycox = document.getElementById('start-button')
const myParagraph = document.getElementById('status-message')

mycox.addEventListener('click', ()=> {
    myParagraph.textContent = 'Button';

});
async function checkArSupport() {
  const supported = navigator.xr && await navigator.xr.isSessionSupported('immersive-ar');

  if (supported) {
    myParagraph.textContent = 'AR is ready!';
  } else {
    myParagraph.textContent = 'AR is not available on this device.';
  }
}

checkArSupport();

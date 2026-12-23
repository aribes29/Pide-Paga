const remember = document.querySelector<HTMLInputElement>('#remember');
const link = document.querySelector<HTMLAnchorElement>('#google-client-link');
if (remember && link) {
  const update = () => {
    link.href = '/auth/google?modo=cliente' + (remember.checked ? '&recordar=1' : '');
  };
  remember.addEventListener('change', update);
  window.addEventListener('pageshow', update);
  update();
}

(() => {
  const tsScript = document.createElement("script");
  tsScript.src = "https://" + ["challenges", "cloudflare", "com"].join(".") + "/turnstile/v0/api.js";
  tsScript.async = true;
  tsScript.defer = true;
  document.head.appendChild(tsScript);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();

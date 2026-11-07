// Light by default; dark only when chosen with the switch (remembered on this device).
    try { if (localStorage.getItem("readie-site-theme") === "dark") document.documentElement.dataset.theme = "dark"; } catch { /* storage can be blocked; the default look still works */ }

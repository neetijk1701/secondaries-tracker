// Site settings. googleClientId comes from Google Cloud Console → APIs & Services → Credentials (OAuth client ID, Web application).
// Leave it empty to hide the Google Drive option.
window.SECONDARIES_CONFIG = {
  googleClientId: "1003112054197-15la8una8v449hesa412spe0sb5nangb.apps.googleusercontent.com",
  // Navigating Premed articles linked from inside the app. Keys are used in index.html; values are article IDs
  // from navigating-premed/content/ids.json (URL: guideBase + id + "/"). Leave guideBase empty to hide every guide link.
  guideBase: "https://navigating-premed.nak-tools.workers.dev/a/",
  guide: {
    reflect: "ordinary-stories-can-yield-extraordinary-reflections",
    feedback: "when-someone-gives-you-difficult-feedback",
    letters: "when-you-are-preparing-to-ask-for-a-letter",
    reuse: "secondaries-reuse-intelligently",
    interviews: "outline-dont-script"
  }
};

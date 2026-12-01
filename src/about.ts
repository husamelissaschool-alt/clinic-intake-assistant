// NEW IN WEEK 2. This file did not exist in the baseline.
//
// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the "about" block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 2',
  feature: 'Summarize an intake form',
  description:
    'The front desk for Harbor Clinic with one AI feature: a Summarize intake button that asks the ' +
    'local server for a three-line summary of the selected patient\'s form. The server builds the ' +
    'text, adds the instructions and your Gemini key, and calls the model. Everything runs on this ' +
    'computer, and every patient is fictional.',
}

// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the description block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 2',
  feature: 'Summarize an intake form',
  description:
    'The front desk for Harbor Clinic with its first AI feature: a Summarize intake button that asks ' +
    'the local server for the four lines a nurse reads before calling the patient in, out of the forty ' +
    'fields on the form. The server builds the text without the patient\'s name or contact details, ' +
    'adds the instructions and your Gemini key, and calls the model. The browser never sees either. ' +
    'Everything runs on this computer.',
}

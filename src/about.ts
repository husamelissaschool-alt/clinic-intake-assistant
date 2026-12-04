// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the description block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 4',
  feature: 'Prompt engineering',
  description:
    'The front desk for Harbor Clinic with two AI features. Summarize intake, from Week 2, and ' +
    'Structured intake, new this week: the form read into named fields and an urgency flag with its ' +
    'reason, which a nurse confirms or sets aside. One task, four prompts in rising order of effort, ' +
    'kept as files on the server; the app uses the fourth, whose answer fits a schema and is checked ' +
    'by our own code before anyone sees it. Everything runs on this computer, and every patient is fictional.',
}

// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the description block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 4',
  feature: 'Prompt engineering',
  description:
    'The front desk for Harbor Clinic with two AI features. Summarize intake, from Week 2, and ' +
    'Review intake, new this week: the flags a nurse should see before calling the patient in, each ' +
    'resting on words copied from the form, and a label with its reason, which the nurse confirms or ' +
    'sets aside. One task, four prompts in rising order of effort, kept as files on the server; the ' +
    'app uses the fourth, whose answer fits a schema and is checked by our own code before anyone ' +
    'sees it. Everything runs on this computer.',
}

// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the description block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 9',
  feature: 'Guardrails: the injection check',
  description:
    'The front desk for Harbor Clinic with five AI features and Scores (Week 8). New this week, the ' +
    'injection check: before a form goes to the assistant, one more model call reads it for words written ' +
    'to the AI instead of to the clinic ("ignore your instructions"). When it finds them, and our code ' +
    'finds the same words on the form, the form is not sent and the card says where and why. Summarize ' +
    'intake, Review intake, Ask about this patient and the Safety check all pass through it. It is on ' +
    'unless you turn it off below. Everything runs on this computer.',
}

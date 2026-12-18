// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the description block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 9',
  feature: 'Guardrails: the injection check',
  description:
    'The front desk for Harbor Clinic with five AI features and Scores (Week 8). New this week, the ' +
    'injection check: before a form goes to the model, code reads every box for words aimed at the AI ' +
    '("ignore your instructions", "note to the AI assistant"). When it finds them, the form is not sent ' +
    'and the card says which box and which words. Summarize intake, Review intake, Ask about this patient ' +
    'and the Safety check all pass through it. It is on unless you turn it off below. Everything runs ' +
    'on this computer.',
}

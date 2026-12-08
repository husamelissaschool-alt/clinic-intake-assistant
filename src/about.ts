// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the description block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 5',
  feature: 'A chat application',
  description:
    'The front desk for Harbor Clinic with three AI features. Summarize intake (Week 2) and Review ' +
    'intake (Week 4), and Ask about this patient, new this week: the nurse asks short questions ' +
    'about the form on screen and the answer appears as it is written. The model remembers nothing ' +
    'between questions, so the server keeps the conversation in its database and sends it with ' +
    'every question; the tokens in under each answer grow as the conversation does. Everything ' +
    'runs on this computer.',
}

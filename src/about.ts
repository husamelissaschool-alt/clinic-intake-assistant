// What this version of the app is. The Settings panel shows it at the top, so anyone running
// the app can tell which week's release they have and what it does. Each week updates this
// file: that is the whole change for the description block.
export const ABOUT = {
  app: 'Clinic Intake Assistant',
  week: 'Week 6',
  feature: 'Retrieval: the assistant reads the clinic documents',
  description:
    'The front desk for Harbor Clinic with four AI features. Summarize intake (Week 2), Review ' +
    'intake (Week 4), Ask about this patient (Week 5), and the Safety check against the clinic’s ' +
    'rules, new this week: the form\u2019s own medications, allergies and notes are searched against the clinic\u2019s two ' +
    'documents, the closest passages go to the model as rules, and each alert names its source and ' +
    'quotes words that code has checked against the form and the rule. The documents\u2019 embeddings ' +
    'ship with the app as one JSON file. The page is laid out differently from this week: one tabbed ' +
    'panel holds the form and the assistant\u2019s cards, each with its button, because stacked cards ' +
    'were taking up too much of the window. Everything runs on this computer.',
}

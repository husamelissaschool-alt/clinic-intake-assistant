// The boxes and choices printed on the paper form (public/paper/intake-form-blank.png). The page
// uses them to draw the New patient form, and the seed uses the same labels, so a checked box
// means the same thing everywhere. Change a label here and it changes on screen; the paper form
// is a picture, so it has to be redrawn (tools/paper-form/README.md says how).

/** The symptom boxes, in the four groups printed on the form. About twenty boxes. */
export const SYMPTOM_GROUPS: { group: string; items: string[] }[] = [
  { group: 'General', items: ['Fever or chills', 'Fatigue', 'Unexpected weight loss', 'Trouble sleeping', 'Dizziness or fainting'] },
  { group: 'Head and chest', items: ['Headache', 'Ear pain or sore throat', 'Chest pain or tightness', 'Shortness of breath', 'Cough', 'Palpitations'] },
  { group: 'Stomach', items: ['Nausea or vomiting', 'Diarrhea or constipation', 'Abdominal pain', 'Urinary problems'] },
  { group: 'Pain and skin', items: ['Joint or muscle pain', 'Swelling', 'Rash or skin changes', 'Recent fall or injury', 'Numbness or tingling'] },
]
export const SYMPTOMS: string[] = SYMPTOM_GROUPS.flatMap((g) => g.items)

/** "Have you ever been told you have..." */
export const CONDITIONS: string[] = [
  'High blood pressure', 'High cholesterol', 'Diabetes', 'Asthma or COPD',
  'Heart disease', 'Irregular heartbeat', 'Stroke', 'Thyroid condition',
  'Kidney disease', 'Cancer', 'Depression or anxiety', 'Arthritis',
]

/** "Has a parent, brother or sister had..." */
export const FAMILY_HISTORY: string[] = [
  'Heart disease', 'High blood pressure', 'Diabetes', 'Stroke',
  'Cancer', 'Asthma', 'Kidney disease', 'Mental illness',
]

export const SEX_OPTIONS = ['Female', 'Male', 'Other', 'Prefer not to say']
export const SEVERITY_OPTIONS = ['Mild', 'Moderate', 'Severe']
export const YES_NO_OPTIONS = ['No', 'Yes', 'Not sure']
export const TOBACCO_OPTIONS = ['Never', 'Former', 'Current']
export const ALCOHOL_OPTIONS = ['None', 'Occasionally', 'Weekly', 'Daily']
export const PREGNANCY_OPTIONS = ['Does not apply', 'No', 'Yes', 'Breastfeeding', 'Not sure']
export const CONTACT_OPTIONS = ['Phone call', 'Text message', 'Email']
export const SIGNED_BY_OPTIONS = ['Patient', 'Parent or guardian']
export const LANGUAGE_OPTIONS = ['English', 'Spanish', 'Russian', 'Mandarin', 'Vietnamese', 'Tagalog', 'Arabic', 'Other']

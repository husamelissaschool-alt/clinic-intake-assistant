// Six fictional patients. Every person, address, phone number and member ID here is invented.
// The same records are loaded into the database by supabase/seed.sql.
import type { PatientRow } from '../lib/types'

export const SAMPLE_ROWS: PatientRow[] = [
  {
    "id": "00000000-0000-4000-8000-000000000001",
    "record_no": "004-218",
    "first_name": "Daniel",
    "middle_initial": "M",
    "last_name": "Reyes",
    "date_of_birth": "1968-03-14",
    "sex": "Male",
    "phone": "555-0141",
    "email": "daniel.reyes@example.com",
    "language": "English",
    "emergency_contact": {
      "name": "Ana Reyes",
      "relation": "Spouse",
      "phone": "555-0142"
    },
    "insurance": {
      "company": "Northlake Health Plan",
      "plan": "Select HMO",
      "member_id": "NL-48213-07",
      "group_no": "GRP-2207"
    },
    "intake_forms": [
      {
        "visit_date": "2027-01-19",
        "arrived_at": "09:42",
        "signed_at": "09:38",
        "reason": "Tight feeling in my chest since about 6 this morning. Gets worse when I take the stairs.",
        "started": "Today, about 6 AM",
        "pain_score": 4,
        "symptoms": [
          "Chest pain or tightness"
        ],
        "conditions": [
          "High blood pressure"
        ],
        "medications": [
          {
            "name": "Lisinopril",
            "dose": "10 mg",
            "frequency": "Once a day",
            "note": "Forgot it yesterday"
          }
        ],
        "allergies": [
          {
            "name": "Penicillin",
            "reaction": "Hives"
          }
        ],
        "no_known_allergies": false,
        "blood_thinner": "No",
        "tobacco": "Former",
        "notes": "My father had a heart attack at 61.",
        "preferred_times": "Any morning"
      }
    ]
  },
  {
    "id": "00000000-0000-4000-8000-000000000002",
    "record_no": "004-219",
    "first_name": "Priya",
    "middle_initial": "S",
    "last_name": "Natarajan",
    "date_of_birth": "1992-07-22",
    "sex": "Female",
    "phone": "555-0166",
    "email": "priya.natarajan@example.com",
    "language": "English",
    "emergency_contact": {
      "name": "Arjun Natarajan",
      "relation": "Brother",
      "phone": "555-0167"
    },
    "insurance": {
      "company": "Northlake Health Plan",
      "plan": "Choice PPO",
      "member_id": "NL-51907-02",
      "group_no": "GRP-3310"
    },
    "intake_forms": [
      {
        "visit_date": "2027-01-19",
        "arrived_at": "09:51",
        "signed_at": "09:47",
        "reason": "Dry cough for about two weeks. It is worse at night and keeps me awake. No fever that I have noticed.",
        "started": "About two weeks ago",
        "pain_score": 2,
        "symptoms": [
          "Cough",
          "Trouble sleeping",
          "Fatigue"
        ],
        "conditions": [
          "Asthma or COPD"
        ],
        "medications": [
          {
            "name": "Albuterol inhaler",
            "dose": "2 puffs",
            "frequency": "As needed",
            "note": "Using it more this week"
          },
          {
            "name": "Multivitamin",
            "dose": "1 tablet",
            "frequency": "Once a day",
            "note": ""
          }
        ],
        "allergies": [],
        "no_known_allergies": true,
        "blood_thinner": "No",
        "tobacco": "Never",
        "notes": "I need to be back at work by 11:30 if possible.",
        "preferred_times": "Before work or after 5 PM"
      }
    ]
  },
  {
    "id": "00000000-0000-4000-8000-000000000003",
    "record_no": "004-220",
    "first_name": "Tom",
    "middle_initial": "R",
    "last_name": "Whitfield",
    "date_of_birth": "1955-11-02",
    "sex": "Male",
    "phone": "555-0117",
    "email": "",
    "language": "English",
    "emergency_contact": {
      "name": "Carol Whitfield",
      "relation": "Daughter",
      "phone": "555-0118"
    },
    "insurance": {
      "company": "Northlake Health Plan",
      "plan": "Senior Care HMO",
      "member_id": "NL-20455-01",
      "group_no": "GRP-6500"
    },
    "intake_forms": [
      {
        "visit_date": "2027-01-19",
        "arrived_at": "10:03",
        "signed_at": "09:58",
        "reason": "Slipped on my front steps on Sunday and landed on my right knee. It is swollen and hard to bend. I can walk on it but slowly.",
        "started": "Sunday, two days ago",
        "pain_score": 6,
        "symptoms": [
          "Joint or muscle pain",
          "Swelling",
          "Recent fall or injury"
        ],
        "conditions": [
          "Diabetes",
          "Irregular heartbeat",
          "High cholesterol"
        ],
        "medications": [
          {
            "name": "Warfarin",
            "dose": "5 mg",
            "frequency": "Once a day",
            "note": "Blood thinner"
          },
          {
            "name": "Metformin",
            "dose": "500 mg",
            "frequency": "Twice a day",
            "note": ""
          },
          {
            "name": "Atorvastatin",
            "dose": "20 mg",
            "frequency": "At bedtime",
            "note": ""
          }
        ],
        "allergies": [
          {
            "name": "Sulfa drugs",
            "reaction": "Rash"
          },
          {
            "name": "Latex",
            "reaction": "Itching"
          }
        ],
        "no_known_allergies": false,
        "blood_thinner": "Yes",
        "tobacco": "Never",
        "notes": "There is a large bruise on the knee that has been spreading since yesterday.",
        "preferred_times": "Daughter can drive me any weekday"
      }
    ]
  },
  {
    "id": "00000000-0000-4000-8000-000000000004",
    "record_no": "004-221",
    "first_name": "Maya",
    "middle_initial": "A",
    "last_name": "Okafor",
    "date_of_birth": "1997-05-09",
    "sex": "Female",
    "phone": "555-0129",
    "email": "maya.okafor@example.com",
    "language": "English",
    "emergency_contact": {
      "name": "Chidi Okafor",
      "relation": "Husband",
      "phone": ""
    },
    "insurance": {
      "company": "Northlake Health Plan",
      "plan": "Choice PPO",
      "member_id": "NL-63021-04",
      "group_no": "GRP-4102"
    },
    "intake_forms": [
      {
        "visit_date": "2027-01-19",
        "arrived_at": "10:10",
        "signed_at": "10:06",
        "reason": "Yearly checkup. I also need a health form signed for my new job.",
        "started": "Does not apply",
        "pain_score": 0,
        "symptoms": [],
        "conditions": [],
        "medications": [
          {
            "name": "Cetirizine",
            "dose": "10 mg",
            "frequency": "As needed",
            "note": "For seasonal allergies"
          },
          {
            "name": "Vitamin D",
            "dose": "1000 IU",
            "frequency": "Once a day",
            "note": ""
          }
        ],
        "allergies": [
          {
            "name": "Peanuts",
            "reaction": "Lip swelling. I carry an epinephrine pen."
          }
        ],
        "no_known_allergies": false,
        "blood_thinner": "No",
        "tobacco": "Never",
        "notes": "My mother has type 2 diabetes. I will bring the job health form with me.",
        "preferred_times": "Weekdays after 3 PM"
      }
    ]
  },
  {
    "id": "00000000-0000-4000-8000-000000000005",
    "record_no": "004-222",
    "first_name": "Elena",
    "middle_initial": "V",
    "last_name": "Sokolova",
    "date_of_birth": "1960-09-30",
    "sex": "Female",
    "phone": "555-0152",
    "email": "",
    "language": "Russian",
    "emergency_contact": {
      "name": "Irina Sokolova",
      "relation": "Daughter",
      "phone": "555-0153"
    },
    "insurance": {
      "company": "Northlake Health Plan",
      "plan": "Senior Care HMO",
      "member_id": "NL-20787-01",
      "group_no": "GRP-6500"
    },
    "intake_forms": [
      {
        "visit_date": "2027-01-19",
        "arrived_at": "10:18",
        "signed_at": "10:14",
        "reason": "I need refills of my blood pressure pill and my thyroid pill. I ran out of the thyroid pill three days ago.",
        "started": "Ran out three days ago",
        "pain_score": 0,
        "symptoms": [
          "Fatigue"
        ],
        "conditions": [
          "High blood pressure",
          "Thyroid condition"
        ],
        "medications": [
          {
            "name": "Amlodipine",
            "dose": "5 mg",
            "frequency": "Once a day",
            "note": ""
          },
          {
            "name": "Levothyroxine",
            "dose": "75 mcg",
            "frequency": "Every morning",
            "note": "Ran out three days ago"
          },
          {
            "name": "Calcium with vitamin D",
            "dose": "1 tablet",
            "frequency": "Once a day",
            "note": ""
          }
        ],
        "allergies": [
          {
            "name": "Codeine",
            "reaction": "Nausea"
          }
        ],
        "no_known_allergies": false,
        "blood_thinner": "No",
        "tobacco": "Never",
        "notes": "My daughter Irina can translate by phone if needed.",
        "preferred_times": "Mornings, but not Fridays"
      }
    ]
  },
  {
    "id": "00000000-0000-4000-8000-000000000006",
    "record_no": "004-223",
    "first_name": "James",
    "middle_initial": "T",
    "last_name": "Carter",
    "date_of_birth": "1984-12-05",
    "sex": "Male",
    "phone": "555-0174",
    "email": "james.carter@example.com",
    "language": "English",
    "emergency_contact": {
      "name": "Dana Carter",
      "relation": "Sister",
      "phone": "555-0175"
    },
    "insurance": null,
    "intake_forms": [
      {
        "visit_date": "2027-01-19",
        "arrived_at": "10:24",
        "signed_at": "10:20",
        "reason": "Red itchy rash on my left forearm for four days. It started after yard work on Friday. It is not spreading much.",
        "started": "Friday, four days ago",
        "pain_score": 3,
        "symptoms": [
          "Rash or skin changes"
        ],
        "conditions": [],
        "medications": [
          {
            "name": "Ibuprofen",
            "dose": "400 mg",
            "frequency": "As needed",
            "note": ""
          },
          {
            "name": "Hydrocortisone cream 1%",
            "dose": "Thin layer",
            "frequency": "Twice a day",
            "note": "Bought at the pharmacy"
          }
        ],
        "allergies": [],
        "no_known_allergies": true,
        "blood_thinner": "No",
        "tobacco": "Current",
        "notes": "No insurance right now. Please tell me the cost before any tests.",
        "preferred_times": "Lunch hour or Saturdays"
      }
    ]
  }
]

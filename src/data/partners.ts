import type { Partner, ShadowingDrill } from "../types.ts";

export const STUDIO_HERO_IMAGE = "/src/assets/images/studio_hero_1797769972882.jpg";

export const PARTNERS: Partner[] = [
  {
    id: "rahul",
    name: "Rahul Sharma",
    role: "Science & Everyday Ideas",
    location: "Bengaluru",
    accent: "Indian Neutral",
    voiceName: "Puck",
    image: "/src/assets/images/anime_rahul_1798216492202.jpg",
    bio: "Easygoing Indian speaker who keeps things relaxed. Chat casually about basic science, everyday life, opinions, or literally any topic.",
    pace: "Natural · 140 wpm",
    scenarios: [
      {
        id: "rahul-open-science",
        title: "Open Chat & Basic Science",
        brief:
          "Casual, open-ended talk on anything you like—basic science curiosity, cool facts, space, gadgets, work, school, or just how your day went.",
        level: "Intermediate (B1–B2)",
        focusTag: "Open chat & tenses",
        openingLine:
          "Hey! How's it going today? Tell me whatever's on your mind—we can chat about any fun science topic, your day, or anything else.",
        suggestedPrompts: [
          "Ask or talk about any basic science topic you find interesting.",
          "Share something you did recently using simple past tense.",
        ],
      },
      {
        id: "rahul-debate",
        title: "Casual Opinions & Debate",
        brief:
          "Share your thoughts on everyday topics—phones, work, AI, sports, or movies—and practice agreeing or disagreeing politely.",
        level: "Upper-Int (B2)",
        focusTag: "Opinions & connectors",
        openingLine:
          "Hey, ready for a fun chat? Pick any topic you want to talk for or against—gadgets, cricket, habits, movies, anything!",
        suggestedPrompts: [
          "Start with 'I feel that…' and give one simple example.",
          "Respond politely using 'I see your point, but…'",
        ],
      },
    ],
  },
  {
    id: "ananya",
    name: "Ananya Deshmukh",
    role: "Daily English & Fluency",
    location: "Mumbai",
    accent: "Urban Indian",
    voiceName: "Aoede",
    image: "/src/assets/images/anime_ananya_1798216491213.jpg",
    bio: "Warm, patient Indian speaker with Hinglish help whenever you get stuck. Talk freely about anything—no fixed script needed.",
    pace: "Unrushed · 135 wpm",
    scenarios: [
      {
        id: "ananya-casual",
        title: "Open Everyday Chat",
        brief:
          "A relaxed, free-flowing conversation open to any topic—friends, hobbies, music, movies, sports, basic science, work, or weekend plans.",
        level: "Intermediate (B1–B2)",
        focusTag: "Daily fluency & articles",
        openingLine:
          "Hey! What's up? Feel free to start with anything—your day, a movie, cricket, or whatever you feel like talking about.",
        suggestedPrompts: [
          "Talk about anything interesting from your week or favorite hobby.",
          "If stuck on a word, say it in Hinglish—she'll teach you the English!",
        ],
      },
      {
        id: "ananya-doubts",
        title: "Questions & Asking Politely",
        brief:
          "Practice asking questions politely in everyday life, talking through any topic you want explained, and building smooth spoken English.",
        level: "Intermediate (B1–B2)",
        focusTag: "Polite questions & prepositions",
        openingLine:
          "Hey, nice to talk to you! Got something you're curious about, or just want to chat about anything simple today?",
        suggestedPrompts: [
          "Say 'I have a question' instead of 'I am having one doubt'.",
          "Explain how long you've been practicing using 'for' or 'since'.",
        ],
      },
    ],
  },
  {
    id: "maya",
    name: "Maya Patel",
    role: "Interviews & Clear Speaking",
    location: "Toronto",
    accent: "Global English",
    voiceName: "Kore",
    image: "/src/assets/images/anime_maya_1798216492666.jpg",
    bio: "Clear international English great for interviews, presentations, discussions, and expressing your ideas with confidence anywhere.",
    pace: "Measured · 130 wpm",
    scenarios: [
      {
        id: "maya-scholarship",
        title: "Interview & Self-Introduction",
        brief:
          "Build structured, grammatically clean answers about your background, strengths, achievements, and future goals.",
        level: "Advanced (C1)",
        focusTag: "Complex clauses & flow",
        openingLine:
          "Hi, glad we're talking! Tell me a little about something you've done recently that you feel proud of.",
        suggestedPrompts: [
          "Give one personal example in past tense and what you learned.",
          "Use connectors like 'For example' or 'That taught me how to…'",
        ],
      },
      {
        id: "maya-study",
        title: "Explaining Ideas Clearly",
        brief:
          "Practice comparing ideas, explaining topics aloud, and summarizing thoughts cleanly using 'for' and 'since' accurately.",
        level: "Intermediate (B1–B2)",
        focusTag: "For vs. since",
        openingLine:
          "Hey! Want to practice explaining something you care about? How long have you been learning or working on it?",
        suggestedPrompts: [
          "Avoid 'I am studying from Monday'—use 'I've been studying since Monday'.",
        ],
      },
    ],
  },
  {
    id: "oliver",
    name: "Oliver Bennett",
    role: "Global Conversation",
    location: "London",
    accent: "British RP",
    voiceName: "Charon",
    image: "/src/assets/images/anime_oliver_1798216492826.jpg",
    bio: "Relaxed British English for everyday conversations, storytelling, travel, and speaking comfortably with people anywhere.",
    pace: "Unrushed · 135 wpm",
    scenarios: [
      {
        id: "oliver-exchange",
        title: "Meeting Someone Abroad",
        brief:
          "Introduce yourself, your city, local culture, festivals, and favorite interests naturally in international small talk.",
        level: "Upper-Int (B2)",
        focusTag: "Culture & /v/ vs /w/",
        openingLine:
          "Hi there! Lovely to meet you. What's life like where you live, and what do you enjoy most about it?",
        suggestedPrompts: [
          "Describe your normal routine and one festival or tradition you enjoy.",
          "Ask Oliver a casual question about life in London.",
        ],
      },
      {
        id: "oliver-reading",
        title: "Stories, Books & Movies",
        brief:
          "Retell a book, movie, trip, or real-life moment smoothly in natural past tense without losing flow or confidence.",
        level: "Advanced (C1)",
        focusTag: "Conditionals & linking",
        openingLine:
          "Hey! If you could step inside any book, movie, or place for one day, which one would you pick and why?",
        suggestedPrompts: [
          "Use 'If I could visit…, I would…'",
        ],
      },
    ],
  },
];

export const SHADOWING_DRILLS: ShadowingDrill[] = [
  {
    id: "in-for-since",
    type: "grammar",
    focus: "For / Since (not 'from')",
    category: "Prepositions",
    sentence: "I've been practicing spoken English for two days, since Monday morning.",
    wrongExample: "I am practicing spoken English from two days.",
    ipaOrRule: "Duration → for + have been · Start point → since + have been",
    tip: "With ongoing actions from the past to now, switch 'am practicing from' to 'have been practicing for/since'.",
    hinglishTip: "Agar kaam past se ab tak chal raha hai, toh 'from two days' nahi — 'have been ... for two days' ya 'since Monday' bolo.",
    accent: "Indian Neutral",
    voiceName: "Puck",
  },
  {
    id: "in-stative-ing",
    type: "grammar",
    focus: "Have / Know (not 'having/knowing')",
    category: "Tense",
    sentence: "I have a quick doubt about this question, and I know how to check it.",
    wrongExample: "I am having one doubt and I am knowing the answer.",
    ipaOrRule: "State verbs (have, know, want, understand) → Simple Present",
    tip: "Avoid adding '-ing' to state verbs like have, know, believe, and prefer.",
    hinglishTip: "'I am having a doubt' aur 'I am knowing' mat bolo — seedha 'I have a doubt' aur 'I know' use karo.",
    accent: "Indian Neutral",
    voiceName: "Aoede",
  },
  {
    id: "in-class-clean",
    type: "grammar",
    focus: "Everyday Clean Phrasing",
    category: "Prepositions",
    sentence: "Let's discuss the plan tomorrow, and please return the book before evening.",
    wrongExample: "Let's discuss about the plan tomorrow and return back the book.",
    ipaOrRule: "discuss (no 'about') · return (no 'back')",
    tip: "Drop redundant extras: 'discuss' already means talk about, and 'return' already means give back.",
    hinglishTip: "'Discuss about' mein 'about' extra hai aur 'return back' mein 'back' extra hai — simple 'discuss' aur 'return' bolo.",
    accent: "British RP",
    voiceName: "Charon",
  },
  {
    id: "in-did-base",
    type: "grammar",
    focus: "Did + Base Verb",
    category: "Tense",
    sentence: "I didn't know about the call—did you talk to him yesterday?",
    wrongExample: "I didn't knew about the call—did you talked to him?",
    ipaOrRule: "did / didn't + base verb (know, go, talk, tell)",
    tip: "Once 'did' carries the past tense, the main verb goes right back to its simple base form.",
    hinglishTip: "Jab 'did' ya 'didn't' lag jaaye, toh main verb ko base form mein rakho: 'didn't know', 'did you talk' — double past mat lagao.",
    accent: "Indian Neutral",
    voiceName: "Puck",
  },
  {
    id: "in-myself-intro",
    type: "grammar",
    focus: "Confident Introduction",
    category: "Pronouns",
    sentence: "Hi, I'm Aarav, and I'm from India.",
    wrongExample: "Myself Aarav, I am belonging to India.",
    ipaOrRule: "Use 'I'm [name]' or 'My name is [name]' · 'I'm from'",
    tip: "Keep introductions crisp and direct—great for meetings, interviews, or meeting someone new.",
    hinglishTip: "Intro dete waqt 'Myself...' ki jagah 'Hi, I'm...' ya 'My name is...' bolo — zyada confident aur natural lagta hai.",
    accent: "Indian Neutral",
    voiceName: "Puck",
  },
  {
    id: "in-articles",
    type: "grammar",
    focus: "Articles (a / an / the)",
    category: "Articles",
    sentence: "I reached early and borrowed an umbrella from the office.",
    wrongExample: "I reached early and borrowed umbrella from office.",
    ipaOrRule: "a + consonant · an + vowel sound · the + specific place/item",
    tip: "Keep 'a', 'an', and 'the' soft and quick—don't drop them completely.",
    hinglishTip: "'Umbrella' se pehle 'an' aur specific 'office' se pehle 'the' lightly jodo — bilkul drop mat karo.",
    accent: "Indian Neutral",
    voiceName: "Aoede",
  },
  {
    id: "pron-v-w",
    type: "pronunciation",
    focus: "Clear /v/ vs. /w/",
    category: "Consonants",
    sentence: "We had a very warm welcome while visiting the west village.",
    ipaOrRule: "/wiː · ˈvɛri · wɔːrm · ˈwɛlkəm · waɪl · ˈvɪzɪtɪŋ · wɛst · ˈvɪlɪdʒ/",
    tip: "For /v/, gently touch top teeth to lower lip and vibrate. For /w/, round both lips like blowing a whistle.",
    hinglishTip: "/v/ ke liye upar wale teeth ko lower lip par touch karo (very, visit). /w/ ke liye lips ko round karo jaise 'oo' bolte ho (we, warm).",
    accent: "British RP",
    voiceName: "Charon",
  },
  {
    id: "pron-th-fricative",
    type: "pronunciation",
    focus: "Crisp /θ/ and /ð/",
    category: "Consonants",
    sentence: "I think that both of these methods are worth trying through the week.",
    ipaOrRule: "/θɪŋk · ðæt · boʊθ · ðiːz · ˈmɛθədz · wɜːrθ/",
    tip: "Let air slide steadily with your tongue lightly between your teeth instead of stopping it hard like 'th' in Hindi.",
    hinglishTip: "Hindi wale hard 'th/dh' ki jagah tongue tip ko teeth ke beech halka rakh kar air pass hone do — 'think', 'three', 'both'.",
    accent: "Indian Neutral",
    voiceName: "Kore",
  },
  {
    id: "pron-word-stress",
    type: "pronunciation",
    focus: "Global Word Stress",
    category: "Stress",
    sentence: "That's an INteresting point about eduCAtion and deVELopment.",
    ipaOrRule: "IN-ter-est-ing · ed-u-CA-tion · de-VEL-op-ment · COM-fort-a-ble",
    tip: "Push energy onto the stressed syllable and let surrounding vowels relax slightly.",
    hinglishTip: "Har syllable ko equal force mat do — stressed part thoda clearly highlight karo: de-VEL-op-ment, edu-CA-tion, COM-fort-able.",
    accent: "British RP",
    voiceName: "Charon",
  },
];

export const HINGLISH_QUICK_EXAMPLES = [
  "Mujhe kal chhutti chahiye kyunki ghar pe function hai.",
  "Mera kaam complete hai par ek baat samajh nahi aayi.",
  "Kya aap please ye point ek baar phir explain kar sakte ho?",
  "Main pichle 3 din se English bolne ki practice kar raha hoon.",
];

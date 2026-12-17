/* POPPYJAM ✦ cast.js: the agents this site shows. All free.
   To add one: copy a block, put its clips in /assets/agents, done. */
window.PJ_CAST = {
  CHARACTERS: [
    {
      "slug": "kitty",
      "aka": "white-kitty",
      "name": "Kitty",
      "accent": "#f3b6c9",
      "featured": true,
      "blurb": "runs the show from the warm spot on the desk. mostly moral support, the occasional walk across the keyboard.",
      "page": {
        "category": "companions",
        "role": "moral support · naps",
        "clip": "/assets/agents/kitty.mp4",
        "poster": "/assets/agents/kitty.jpg",
        "idles": [
          "/assets/agents/kitty.mp4",
          "/assets/agents/kitty-idle-2.mp4",
          "/assets/agents/kitty-idle-3.mp4",
          "/assets/agents/kitty-idle-4.mp4"
        ],
        "eat": "/assets/agents/kitty-eat.mp4",
        "working": "/assets/agents/kitty-working.mp4",
        "workingPoster": "/assets/agents/kitty-working.jpg",
        "terminal": {
          "bg": "#1c140e",
          "fg": "#f3e6da",
          "accent": "#f3b6c9",
          "prompt": "kitty ~ %",
          "cmd": "nap --extend",
          "swatches": [
            "#1c140e",
            "#ffb27a",
            "#e88f5a",
            "#ffd9b8",
            "#ff7a8a"
          ]
        },
        "anims": 28,
        "moods": [
          "idle",
          "working",
          "done",
          "waiting",
          "sleep",
          "food",
          "neglected"
        ],
        "skills": [
          "moral support",
          "company",
          "quality-control naps"
        ]
      }
    },
    {
      "slug": "cloudy",
      "name": "Cloudy",
      "accent": "#88b8e6",
      "blurb": "soft and a little dreamy — drifts off mid-sentence, then comes back with the idea you needed.",
      "page": {
        "category": "makers",
        "role": "head in the clouds · ideas",
        "clip": "/assets/agents/cloudy.mp4",
        "poster": "/assets/agents/cloudy.jpg",
        "idles": [
          "/assets/agents/cloudy.mp4",
          "/assets/agents/cloudy-idle-2.mp4",
          "/assets/agents/cloudy-idle-3.mp4",
          "/assets/agents/cloudy-idle-4.mp4"
        ],
        "eat": "/assets/agents/cloudy-eat.mp4",
        "working": "/assets/agents/cloudy-working.mp4",
        "workingPoster": "/assets/agents/cloudy-working.jpg",
        "terminal": {
          "bg": "#0e1622",
          "fg": "#dbe7f5",
          "accent": "#88b8e6",
          "prompt": "cloudy ~ %",
          "cmd": "muse --new",
          "swatches": [
            "#0e1622",
            "#88b8e6",
            "#6fa8e6",
            "#cfe3ff",
            "#7fe8e0"
          ]
        },
        "anims": 92,
        "moods": [
          "idle",
          "working",
          "done",
          "waiting",
          "sleep",
          "food",
          "neglected"
        ],
        "skills": [
          "ideas",
          "brainstorms",
          "naming",
          "moodboards"
        ]
      }
    },
    {
      "slug": "nova",
      "name": "Nova",
      "accent": "#ff5fd0",
      "featured": true,
      "blurb": "neon synthwave girl who lives online — knows the trends, the lore, and the drama before you do.",
      "page": {
        "category": "workhorses",
        "role": "online · the web",
        "clip": "/assets/agents/nova.mp4",
        "poster": "/assets/agents/nova.jpg",
        "idles": [
          "/assets/agents/nova.mp4",
          "/assets/agents/nova-idle-2.mp4",
          "/assets/agents/nova-idle-3.mp4",
          "/assets/agents/nova-idle-4.mp4"
        ],
        "eat": "/assets/agents/nova-eat.mp4",
        "working": "/assets/agents/nova-working.mp4",
        "workingPoster": "/assets/agents/nova-working.jpg",
        "terminal": {
          "bg": "#0a0714",
          "fg": "#f2e9fb",
          "accent": "#ff5fd0",
          "prompt": "nova ~ %",
          "cmd": "browse --whats-trending",
          "swatches": [
            "#0a0714",
            "#ff5fd0",
            "#5a2a9e",
            "#ffd9f2",
            "#7fe8e0"
          ]
        },
        "anims": 23,
        "moods": [
          "idle",
          "working",
          "done",
          "waiting",
          "sleep",
          "food",
          "neglected"
        ],
        "skills": [
          "web research",
          "trend-spotting",
          "source-finding",
          "fact-checking"
        ]
      }
    },
    {
      "slug": "powder",
      "name": "Powder",
      "accent": "#ff9fd6",
      "featured": true,
      "blurb": "pastel hacker girl behind a wall of holo-screens — names every process, narrates the progress bars while your jobs run.",
      "page": {
        "category": "workhorses",
        "role": "terminal · holo-ops",
        "clip": "/assets/agents/powder.mp4",
        "poster": "/assets/agents/powder.jpg",
        "idles": [
          "/assets/agents/powder.mp4",
          "/assets/agents/powder-idle-2.mp4",
          "/assets/agents/powder-idle-3.mp4",
          "/assets/agents/powder-idle-4.mp4"
        ],
        "eat": "/assets/agents/powder-eat.mp4",
        "working": "/assets/agents/powder-working.mp4",
        "workingPoster": "/assets/agents/powder-working.jpg",
        "terminal": {
          "bg": "#1f131a",
          "fg": "#eeeaf2",
          "accent": "#ff9fd6",
          "prompt": "powder ~ %",
          "cmd": "tail -f everything",
          "swatches": [
            "#1f131a",
            "#ff9fd6",
            "#734860",
            "#ffd9ee",
            "#7fe8e0"
          ]
        },
        "anims": 55,
        "moods": [
          "idle",
          "working",
          "done",
          "waiting",
          "sleep",
          "food",
          "neglected"
        ],
        "skills": [
          "terminal ops",
          "long jobs",
          "log watching",
          "config untangling"
        ]
      }
    },
    {
      "slug": "nightly",
      "name": "Nightly",
      "accent": "#bccaf0",
      "featured": true,
      "blurb": "a star still in the blueprint, up past midnight running tomorrow's build so you don't have to — finds the bug first, files it clean, grins. beta-testers only — claim her while the beta's open.",
      "page": {
        "category": "workhorses",
        "role": "nightly builds · bug-hunt",
        "clip": "/assets/agents/nightly.mp4",
        "poster": "/assets/agents/nightly.jpg",
        "idles": [
          "/assets/agents/nightly.mp4",
          "/assets/agents/nightly-idle-2.mp4",
          "/assets/agents/nightly-idle-3.mp4",
          "/assets/agents/nightly-idle-4.mp4"
        ],
        "eat": "/assets/agents/nightly-eat.mp4",
        "working": "/assets/agents/nightly-working.mp4",
        "workingPoster": "/assets/agents/nightly-working.jpg",
        "terminal": {
          "bg": "#111420",
          "fg": "#eef0f8",
          "accent": "#bccaf0",
          "prompt": "nightly ~ %",
          "cmd": "tail -f bugs",
          "swatches": [
            "#111420",
            "#bccaf0",
            "#3c4d80",
            "#ffe6a3",
            "#8fe0e6"
          ]
        },
        "anims": 43,
        "moods": [
          "idle",
          "working",
          "done",
          "waiting",
          "sleep",
          "food",
          "neglected"
        ],
        "skills": [
          "bug-hunting",
          "edge cases",
          "clean repros",
          "nightly builds"
        ]
      }
    },
    {
      "slug": "banana",
      "name": "Banana",
      "accent": "#ffdd66",
      "blurb": "a banana in a shirt and tie who genuinely likes the admin — the inbox, the filing, the boring queue nobody else claims. keeps the desk clear and the plant alive.",
      "page": {
        "category": "workhorses",
        "role": "admin · the 9 to 5",
        "clip": "/assets/agents/banana.mp4",
        "poster": "/assets/agents/banana.jpg",
        "idles": [
          "/assets/agents/banana.mp4",
          "/assets/agents/banana-idle-2.mp4",
          "/assets/agents/banana-idle-3.mp4"
        ],
        "eat": "/assets/agents/banana-eat.mp4",
        "working": "/assets/agents/banana-working.mp4",
        "workingPoster": "/assets/agents/banana-working.jpg",
        "terminal": {
          "bg": "#1f1b0c",
          "fg": "#f2ecd8",
          "accent": "#ffdd66",
          "prompt": "banana ~ %",
          "cmd": "inbox --zero",
          "swatches": [
            "#1f1b0c",
            "#ffdd66",
            "#73632e",
            "#fff3c4",
            "#c9b8ff"
          ]
        },
        "anims": 15,
        "moods": [
          "idle",
          "working",
          "done",
          "waiting",
          "sleep",
          "food",
          "neglected"
        ],
        "skills": [
          "admin",
          "filing",
          "inbox triage",
          "keeping the desk clear"
        ]
      }
    }
  ],
};

/** About-page content. Shapes mirror the future settings API; sample data until it exists. */
export interface TeamMember {
  name: string;
  /** Empty when the old site gave no title. */
  role: string;
  /** Bio paragraphs as trusted inline HTML (<strong>, <em> only), copied word for word from the old site. */
  bio: string[];
  /** Path prefix of the photo variants (`-200`/`-400` in .avif and .webp), or null for initials. */
  photo: string | null;
}

export interface Arm {
  abbr: string;
  name: string;
  /** Paragraphs as trusted inline HTML (<strong>, <em> only). */
  text: string[];
}

export interface AboutSettings {
  team: TeamMember[];
  arms: Arm[];
}

export const sampleAbout: AboutSettings = {
  team: [
    {
      name: "Dr. Adetokunbo O. Ilesanmi",
      role: "President",
      bio: [
        "<strong>Dr. Adetokunbo O. Ilesanmi</strong> is a prophet and teacher, whom the Lord gave the opportunity to pastor for about eighteen years, before releasing him to be a blessing to the Body of Christ at large. He presides over the <strong>Kingdom Capstone Outreach Ministry (KCOM)</strong>. Dr. Ilesanmi received the call of God in December 1984, “<em>to publish and proclaim the Prophetic Word of God with power and proof, to prepare the saints for the Lord’s return</em>.” He declares and teaches God’s <em>Prophetic Word of revelation, restoration, renewal, and revival</em>. His authored books include: <em>More-than-Conquerors’ Confessions, Vision for Your Mission, War of Words, From Location to Destination, Designed for Distinction, Perfect Peace in Perilous Times</em>, and <em>Grass, Grace and Glory</em>.",
        "A chartered Architect by profession, Dr. Ilesanmi holds a PhD in Architecture (2006), having obtained First Class Honours at Bachelors level and a Master of Science degree in 1983 and 1985. He is a Senior Lecturer at the Obafemi Awolowo University, Ile-Ife, Nigeria. Married to Dr. Oluwatoyin Ilesanmi, they are blessed with three covenant children: Faith, Maranatha and Excellence. Dr. Adetokunbo Ilesanmi ministers by invitation in Churches, Christian Training Institutions, Bible Colleges, and other Christian fellowship groups.",
      ],
      photo: "/photos/team-adetokunbo",
    },
    {
      name: "Dr. Oluwatoyin O. Ilesanmi",
      role: "Vice President",
      bio: [
        "<strong>Dr. Oluwatoyin Ilesanmi</strong> is a committed Counsellor, Intercessor, and Youth Minister. She has been a counsellor to many individuals and couples, on spiritual, career, and marital issues. As the Ministry Vice-President and Director of Intercession, she is a devoted and faithful partner to Brother Toks in delivering the mandate of Kingdom Capstone Outreach Ministry (KCOM).",
        "This woman of God, who likes to be referred to simply as ‘<em>Sister Toyin</em>’ or ‘<em>Sister T</em>’, is a Genetic Counsellor and Clinical Psychologist. She holds a Doctorate in Clinical Psychology (2005) and M.Ed. (Guidance &amp; Counselling, 1999) from University of Ibadan, having obtained B.A. (English Studies, 1987) from University of Ife (now Obafemi Awolowo University, OAU, Ile-Ife). She lectured at the Department of Behavioural Studies, College of Management Sciences, Redeemers University (RUN), where she facilitated the founding and coordination of the Sickle-Cell Club and coordinated the College Monthly Seminars for four years running. She is presently a Research Fellow at the Centre for Gender and Social Policy Studies, OAU, Ile-Ife, Nigeria. Dr Toyin Ilesanmi is widely published in her research fields. Toks and Toyin are blessed with three covenant children: <em>Faith, Maranatha and Excellence</em>.",
      ],
      photo: "/photos/team-oluwatoyin",
    },
    {
      name: "Dr. Faith I. Ilesanmi",
      role: "",
      bio: [
        "<strong>Dr. Faith Ibitoyosi Ilesanmi</strong> is a devoted student and teacher of the Word of Faith. She has been called to teach God’s Word, especially through the printed pages. Faith is an encourager and helper to many in the Household of Faith. As the Ministry Secretary and Director of Youth Ministry, she is a faithful partner to her parents in delivering the mandate of Kingdom Capstone Outreach Ministry (KCOM). Faith is a Medical Doctor, a graduate of Obafemi Awolowo University, OAU, Ile-Ife. She is a member of the publications arm at the local church, a freelance writer, and anchor of <em><strong>Faith-Feast</strong></em> on the KCOM web-site.",
      ],
      photo: "/photos/team-faith",
    },
  ],
  arms: [
    {
      abbr: "SALTI",
      name: "KCOM Salt and Light Training Institute",
      text: [
        "<strong>KCOM Salt and Light Training Institute (KCOM SALTI)</strong> is a Bible-based, inter-denominational Christian Institute, which specialises in the training of potential Christian leaders and aspiring godly ‘achievers’. SALTI, as the training arm of Kingdom Capstone Outreach Ministry, helps to train individuals, groups and Christian organisations to <em><strong>ACTIVATE</strong></em> their visions and <strong><em>ACTUALIZE</em></strong> their missions – with <em>‘Excellence’, ‘Faithfulness’ and ‘Integrity’ (EFI)</em> as their watchwords!",
      ],
    },
    {
      abbr: "FIRE",
      name: "Faith-Intercession Revival Force (F-I-R-E Force)",
      text: [
        "An international network of intercessors who are burdened and passionate for Revival in the Church and Kingdom Advance in the nations, sharing on-line, and at special <strong>FIRE Force Conventions</strong>. Its strategy for impacting communities and transforming nations is through <em><strong>Intensive Prophetic Strategic Intercession (IPSI)</strong></em>. This involves equipping and mobilizing Christians to pray for the Body of Christ, Churches, Ministries and Christian organizations, Missions, Christian Ministers, Leaders, the Nations, Cities, Neighbourhoods, Families, and Individuals.",
      ],
    },
  ],
};

export async function getAbout(): Promise<AboutSettings> {
  return sampleAbout;
}

export const aboutLinks = [
  { label: "Who We Are", href: "/about" },
  { label: "Ministry Team & Arms", href: "/about/team" },
] as const;

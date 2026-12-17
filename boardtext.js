/* ============================================================
   POPPYJAM ✦ boardtext.js — the floating text-format pill
   ─────────────────────────────────────────────────────────
   Select some text inside a board note or todo (.board-note__text,
   .todo__text — both contenteditable, built by board.js) or the
   agent board's canvas text (.board-text__text, agentboard.js) and a
   narrow pill floats above the selection: bold / italic / underline
   / strike, size − / +, a font picker, a color swatch. The color
   swatch opens the shared PJColorPicker component (colorpicker.js) —
   this file just feeds it the current color and applies what comes
   back. Everything else
   runs through document.execCommand on the LIVE selection, so
   board.js's own `input` listeners pick it up and persist it —
   we never touch pj_items_v1, that's board.js's turf.
   The hand-rolled bits: the size stepper (execCommand's fontSize
   only understands legacy <font size> steps, so we swap those for
   real px <span>s and fire `input` by hand) and the color/font
   path (applyInlineStyle — the desktop board's WKWebView needs
   styleWithCSS re-asserted, <font> droppings normalized to spans,
   and a manual-span fallback when execCommand no-ops outright).
   Fonts you've picked live in their own key (pj_fonts_v1) so they
   survive a reload; the color popover and its saved palette (pj_palette_v1)
   now live in colorpicker.js (the shared PJColorPicker component).
   ============================================================ */

(() => {
  try { document.execCommand("styleWithCSS", false, true); } catch (_) {} // every command below emits style spans

  /* ---- constants ---- */
  const EDITABLE_SELECTOR = ".board-note__text, .todo__text, .board-text__text";
  const SIZE_LADDER = [12, 13, 14, 16, 18, 20, 24, 28, 32, 40, 48];
  const PINNED_FONTS = ["Fredoka", "Space Grotesk", "Silkscreen", "Caveat", "Playfair Display", "JetBrains Mono", "Bungee", "Shantell Sans", "Roboto"];
  const PAGE_FONTS = new Set(PINNED_FONTS.slice(0, 3)); // already loaded by the page — no link injection needed
  const FONTS_KEY = "pj_fonts_v1";

  /* The whole Google Fonts catalogue, packed "Family;cat", ordered by popularity.
     Snapshotted rather than fetched so the picker opens instantly and still works
     with the wifi off — refresh it with `node tools/refresh-fonts.mjs`.
     Categories: s=sans f=serif d=display h=handwriting m=mono.
     Every family name is plain ASCII with no quotes or angle brackets (the refresh
     script asserts that), so they go into markup unescaped. */
  const GF_PACKED = "Roboto;s,Open Sans;s,Google Sans;s,Inter;s,Montserrat;s,Poppins;s,Lato;s,Noto Sans JP;s,Roboto Condensed;s,Roboto Mono;m,Arimo;s,Noto Sans;s,Oswald;s,Raleway;s,DM Sans;s,Nunito;s,Nunito Sans;s,Playfair Display;f,Roboto Slab;f,Rubik;s,Archivo Black;s,Ubuntu;s,Noto Sans KR;s,Kanit;s,Outfit;s,Manrope;s,Merriweather;f,Work Sans;s,Lora;f,PT Sans;s,Bebas Neue;s,Noto Sans TC;s,Mulish;s,Figtree;s,Prompt;s,Plus Jakarta Sans;s,Barlow;s,Bricolage Grotesque;s,Source Sans 3;s,Saira;s,Black Ops One;d,Quicksand;s,IBM Plex Sans;s,Jost;s,Inconsolata;m,Share Tech;s,Karla;s,Smooch Sans;s,Archivo;s,Fira Sans;s,Heebo;s,Noto Serif;f,Titillium Web;s,Space Grotesk;s,JetBrains Mono;m,PT Serif;f,Noto Color Emoji;s,Fjalla One;s,Libre Baskerville;f,Noto Sans SC;s,Cormorant Garamond;f,Lobster Two;d,Dancing Script;h,Libre Franklin;s,Barlow Condensed;s,Source Code Pro;m,Noto Serif JP;f,Changa One;d,Public Sans;s,Anton;s,Josefin Sans;s,EB Garamond;f,Nanum Gothic;s,Lexend;s,Assistant;s,Schibsted Grotesk;s,Sora;s,Cairo;s,Alfa Slab One;d,Inter Tight;s,Bitter;f,Noto Sans Telugu;s,Cabin;s,Red Hat Display;s,Ramabhadra;s,Instrument Serif;f,Mukta;s,Anek Telugu;s,Roboto Flex;s,Hind Siliguri;s,Dosis;s,Noto Sans Khmer;s,Rajdhani;s,M PLUS Rounded 1c;s,Geist;s,Exo 2;s,IBM Plex Mono;m,Fraunces;f,Lilita One;d,Orbitron;s,Urbanist;s,Hind;s,Oxygen;s,Caveat;h,DM Serif Display;f,Source Serif 4;f,Overpass;s,Crimson Text;f,Fredoka;s,Bungee;d,Slabo 27px;f,Cinzel;f,Barlow Semi Condensed;s,Tajawal;s,Instrument Sans;s,Pacifico;h,PT Sans Narrow;s,Merriweather Sans;s,Comfortaa;d,Google Sans Flex;s,Lobster;d,Arvo;f,Teko;s,Abel;s,Geist Mono;m,Noto Sans Thai;s,M PLUS 1p;s,Hanken Grotesk;s,Bodoni Moda;f,Chakra Petch;s,Newsreader;f,Epilogue;s,Questrial;s,Asap;s,ABeeZee;s,Maven Pro;s,Zen Kaku Gothic New;s,Abril Fatface;d,Zilla Slab;f,Marcellus;f,Domine;f,Lexend Deca;s,DM Mono;m,Space Mono;m,Gravitas One;d,Alumni Sans;s,Play;s,Geologica;s,Noto Sans Arabic;s,Albert Sans;s,Almarai;s,Shadows Into Light;h,Varela Round;s,Be Vietnam Pro;s,Archivo Narrow;s,IBM Plex Serif;f,Exo;s,Satisfy;h,Onest;s,Cormorant;f,League Spartan;s,Rethink Sans;s,Frank Ruhl Libre;f,Great Vibes;h,Nanum Myeongjo;f,Lusitana;f,Unbounded;s,Spectral;f,Indie Flower;h,Syne;s,Zen Maru Gothic;s,Crimson Pro;f,Sarabun;s,Roboto Serif;f,Saira Condensed;s,Permanent Marker;h,Noto Serif TC;f,Noto Serif KR;f,Noto Sans Tamil;s,IBM Plex Sans Arabic;s,Sofia Sans;s,Noto Serif SC;f,Kalam;h,Vollkorn;f,Amiri;f,Noto Sans Devanagari;s,Encode Sans;s,Literata;f,Atkinson Hyperlegible;s,Press Start 2P;d,Luckiest Guy;d,Fira Sans Condensed;s,Yellowtail;h,Antic Slab;f,Catamaran;s,Fira Code;m,News Cycle;s,Signika;s,Rowdies;d,Alegreya Sans;s,Yanone Kaffeesatz;s,Righteous;d,Noto Kufi Arabic;s,Baloo 2;d,Russo One;s,DM Serif Text;f,Montserrat Alternates;s,Hammersmith One;s,Cardo;f,Tinos;f,Baskervville;f,Bree Serif;f,Red Hat Text;s,Readex Pro;s,Viga;s,Zeyada;h,LINE Seed JP;s,Aleo;f,Khand;s,Courier Prime;m,Gothic A1;s,Noto Sans Display;s,Shippori Mincho;f,Sawarabi Mincho;f,Crete Round;f,Libre Barcode 39;d,Alegreya;f,Prata;f,Acme;s,Playfair;f,Kumbh Sans;s,Special Elite;d,Advent Pro;s,Amatic SC;h,Hind Madurai;s,Share Tech Mono;m,Cantarell;s,Angkor;d,VT323;m,Changa;s,Alata;s,Bangers;d,Noto Nastaliq Urdu;f,Titan One;d,Tenor Sans;s,Chivo;s,Patua One;d,Noticia Text;f,Allura;h,Noto Naskh Arabic;f,Rubik Mono One;s,Sanchez;f,Noto Sans Mono;s,Comic Neue;h,Sawarabi Gothic;s,Sen;s,IBM Plex Sans Condensed;s,Lexend Giga;s,Courgette;h,Libre Caslon Text;f,Kaushan Script;h,Golos Text;s,Passion One;d,Paytone One;s,Old Standard TT;f,Martel;f,League Gothic;s,Quattrocento;f,Chelsea Market;d,Creepster;d,Noto Sans Bengali;s,Signika Negative;s,Sacramento;h,Nanum Gothic Coding;h,Oleo Script;d,Yantramanav;s,Oxanium;d,Zen Old Mincho;f,Rammetto One;d,BIZ UDPGothic;s,Patrick Hand;h,STIX Two Text;f,Francois One;s,Tangerine;h,Cookie;h,Gruppo;s,Philosopher;s,PT Sans Caption;s,Kosugi Maru;s,Fugaz One;d,Sofia Sans Condensed;s,Antonio;s,Commissioner;s,Actor;s,Alexandria;s,Encode Sans Condensed;s,Unna;f,Gilda Display;f,Libre Bodoni;f,Didact Gothic;s,Gabarito;d,Krub;s,Pathway Gothic One;s,Google Sans Code;m,Playfair Display SC;f,Neuton;f,Rokkitt;f,Ubuntu Condensed;s,Radio Canada;s,Amaranth;s,Forum;d,Poiret One;d,Josefin Slab;f,Rock Salt;h,Quattrocento Sans;s,Jura;s,Bai Jamjuree;s,Berkshire Swash;h,Concert One;d,Lustria;f,Homemade Apple;h,Architects Daughter;h,Biryani;s,Italianno;h,Noto Serif Bengali;f,Parisienne;h,Noto Sans Hebrew;s,PT Mono;m,Monoton;d,Cinzel Decorative;d,Merienda;h,Alex Brush;h,M PLUS 1;s,Black Han Sans;s,Faustina;f,Gloria Hallelujah;h,Besley;f,Hind Guntur;s,Playball;d,Vazirmatn;s,Staatliches;d,Ubuntu Sans;s,Chango;d,Noto Sans HK;s,Unica One;d,Eater;d,Pinyon Script;h,Quantico;s,Delius;h,Gelasio;f,El Messiri;s,Abhaya Libre;f,Mitr;s,Asap Condensed;s,Kaisei Decol;f,Audiowide;d,Ubuntu Mono;m,Arsenal;s,Yeseva One;d,Reenie Beanie;h,Bowlby One SC;d,Andada Pro;f,Fira Mono;m,Sorts Mill Goudy;f,Averia Serif Libre;d,Fira Sans Extra Condensed;s,Goldman;d,UnifrakturMaguntia;d,Blinker;s,Noto Sans Malayalam;s,Hind Vadodara;s,Sofia Sans Extra Condensed;s,GFS Didot;f,Petrona;f,Istok Web;s,Nanum Pen Script;h,Syncopate;s,Racing Sans One;d,Belleza;s,Cormorant Infant;f,Dela Gothic One;d,Dongle;s,Noto Sans Symbols;s,Afacad;s,Reddit Sans;s,Reem Kufi;s,Volkhov;f,Anonymous Pro;m,Lalezar;s,Caveat Brush;h,Noto Serif Display;f,Vidaloka;f,Saira Semi Condensed;s,Kreon;f,Ropa Sans;s,Mr Dafoe;h,Saira Extra Condensed;s,Bad Script;h,Georama;s,Eczar;f,IBM Plex Sans Thai;s,Radley;f,Cousine;m,Mada;s,Nothing You Could Do;h,Zen Kaku Gothic Antique;s,Jua;s,Host Grotesk;s,Monda;s,Michroma;s,Six Caps;s,Cuprum;s,Economica;s,Shippori Mincho B1;f,Varela;s,Mate;f,Amita;h,Belanosima;s,Alice;f,Taviraj;f,Anek Bangla;s,Special Gothic Condensed One;s,Palanquin;s,Calistoga;d,Special Gothic;s,Caprasimo;d,Sofia;h,Gochi Hand;h,Funnel Display;d,Mona Sans;s,Londrina Solid;d,Mukta Malar;s,Ultra;f,Arapey;f,Pangolin;h,Darker Grotesque;s,Funnel Sans;s,M PLUS 2;s,Marck Script;h,REM;s,Gloock;f,Ms Madi;h,Wix Madefor Display;s,Yuji Syuku;f,Alegreya Sans SC;s,Anek Latin;s,Palanquin Dark;s,Khula;s,Atkinson Hyperlegible Next;s,Cabin Condensed;s,Jersey 25;d,Squada One;d,Ruda;s,Aboreto;d,Martel Sans;s,Leckerli One;h,Bowlby One;d,Carter One;d,Mandali;s,Pridi;f,Akshar;s,Gudea;s,Pragati Narrow;s,Julius Sans One;s,Bevan;f,Cutive Mono;m,Pirata One;d,Handlee;h,Niramit;s,Sriracha;h,IBM Plex Sans JP;s,Krona One;s,Livvic;s,Damion;h,Aldrich;s,Tilt Warp;d,Familjen Grotesk;s,Mrs Saint Delafield;h,Shrikhand;d,Andika;s,Sarala;s,Covered By Your Grace;h,Italiana;s,Hachi Maru Pop;h,Adamina;f,Murecho;s,Cedarville Cursive;h,Limelight;d,Fahkwang;s,Wix Madefor Text;s,Charm;h,Potta One;d,Itim;h,Chewy;d,Kiwi Maru;f,BIZ UDGothic;s,Just Another Hand;h,Tomorrow;s,La Belle Aurore;h,Sansita;s,Basic;s,Libre Barcode 128;d,Secular One;s,Charis SIL;f,Skranji;d,MuseoModerno;d,Proza Libre;s,Spline Sans;s,Sintony;s,Germania One;d,Noto Sans Gujarati;s,New Tegomin;f,Ovo;f,Protest Revolution;d,Ma Shan Zheng;h,Electrolize;s,Marcellus SC;f,Fustat;s,IM Fell English;f,Rufina;f,Yrsa;f,Boogaloo;d,Yuji Mai;f,Stardos Stencil;d,Coda;d,Bona Nova SC;f,BenchNine;s,Tektur;d,Noto Sans Sinhala;s,Poller One;d,Nixie One;d,Special Gothic Expanded One;s,Neucha;h,Grenze Gotisch;d,Do Hyeon;s,Lemonada;d,Libre Caslon Display;f,Herr Von Muellerhoff;h,Days One;s,Shadows Into Light Two;h,Wallpoet;d,Corben;d,Parkinsans;s,Anuphan;s,Cabin Sketch;d,Balsamiq Sans;d,Grandstander;d,Glory;s,K2D;s,Fredericka the Great;d,Yatra One;d,Suez One;f,Castoro;f,AR One Sans;s,Athiti;s,Baloo Da 2;d,Aclonica;s,Rye;d,Inria Serif;f,Oooh Baby;h,Rozha One;f,Sofia Sans Semi Condensed;s,Big Shoulders;d,ADLaM Display;d,Lexend Exa;s,Tiro Bangla;f,Gantari;s,Caudex;f,Metrophobic;s,Geo;s,Barriecito;d,Averia Libre;d,Noto Sans Myanmar;s,Spinnaker;s,Pontano Sans;s,Faster One;d,Podkova;f,Annie Use Your Telescope;h,DotGothic16;s,Bellefair;f,Nova Square;d,Judson;f,Magra;s,Kameron;f,Allison;h,Vina Sans;d,Karma;f,Carlito;s,Glegoo;f,Laila;f,PT Serif Caption;f,Trirong;f,Armata;s,Share;s,Oranienbaum;f,Norican;h,Pathway Extreme;s,Kosugi;s,Noto Sans Meetei Mayek;s,Telex;s,Candal;s,Noto Sans Gurmukhi;s,Gowun Batang;f,Pixelify Sans;d,Knewave;d,Allerta Stencil;s,Noto Sans Kannada;s,Fragment Mono;m,Ibarra Real Nova;f,Pattaya;s,Markazi Text;f,Cormorant Upright;f,Quintessential;h,Brygada 1918;f,Klee One;h,Niconne;h,Hina Mincho;f,Cormorant Unicase;f,Graduate;f,Alef;s,BIZ UDPMincho;f,DynaPuff;d,Azeret Mono;m,Mali;h,Enriqueta;f,Lateef;f,Cantata One;f,Schoolbell;h,Ephesis;h,Rancho;h,Overpass Mono;m,Radio Canada Big;s,Chivo Mono;m,Grand Hotel;h,Lexend Zetta;s,Hepta Slab;f,Bentham;f,Rampart One;d,RocknRoll One;s,Nobile;s,Cormorant SC;f,ZCOOL XiaoWei;s,Calligraffitti;h,Noto Sans Georgian;s,Anton SC;s,Nanum Brush Script;h,Mouse Memoirs;s,Red Hat Mono;m,Encode Sans Expanded;s,Chiron GoRound TC;s,Montagu Slab;f,Mochiy Pop One;s,Chonburi;d,Dawning of a New Day;h,Arbutus Slab;f,Style Script;h,IBM Plex Sans KR;s,Kristi;h,Young Serif;f,BioRhyme;f,Caladea;f,Marvel;s,Alatsi;s,Arizonia;h,Fjord One;f,Lacquer;d,Petit Formal Script;h,Honk;d,Spline Sans Mono;m,Noto Serif Georgian;f,Alegreya SC;f,Noto Sans Oriya;s,Libre Barcode 39 Text;d,Almendra;f,Finger Paint;d,Sedgwick Ave Display;h,Seaweed Script;d,Qwitcher Grypen;h,Halant;f,Sniglet;d,Zalando Sans;s,Yusei Magic;s,Noto Emoji;s,Antic Didone;f,Allerta;s,ZCOOL KuaiLe;s,Silkscreen;d,Lexend Peta;s,Afacad Flux;s,Agbalumo;d,Sigmar One;d,Sarina;d,Bellota Text;d,Noto Serif Devanagari;f,Bubblegum Sans;d,Yesteryear;h,Goudy Bookletter 1911;f,Coming Soon;h,Over the Rainbow;h,Recursive;s,Anybody;d,Cal Sans;s,Baloo Thambi 2;d,Anek Devanagari;s,Kantumruy Pro;s,Rosario;s,Oxygen Mono;m,Inria Sans;s,Turret Road;d,Lekton;m,Fondamento;h,Zen Dots;d,Poetsen One;d,Major Mono Display;m,Love Ya Like A Sister;d,Monsieur La Doulaise;h,Hurricane;h,Copse;f,Macondo;d,Average Sans;s,IM Fell English SC;f,MedievalSharp;d,Maitree;f,Sometype Mono;m,Waiting for the Sunrise;h,Delius Unicase;h,Noto Sans Warang Citi;s,Cambay;s,Kaisei Opti;f,Zalando Sans Expanded;s,Overlock;d,Uncial Antiqua;d,Vujahday Script;h,Tilt Neon;d,Tiro Devanagari Hindi;f,IBM Plex Sans Hebrew;s,Flow Circular;d,Amiko;s,Zen Antique;f,Mountains of Christmas;d,Megrim;d,Hanuman;f,Bokor;d,Playpen Sans;h,Gotu;s,Marmelad;s,Trocchi;f,Red Rose;d,Scada;s,Farro;s,Corinthia;h,Oleo Script Swash Caps;d,Koulen;d,Meddon;h,Hedvig Letters Serif;f,Ruslan Display;d,Jockey One;s,Noto Sans Armenian;s,Reddit Sans Condensed;s,Bayon;s,Irish Grover;d,Beth Ellen;h,Bungee Inline;d,UnifrakturCook;d,Kodchasan;s,KoHo;s,Zen Antique Soft;f,Akatab;s,Kadwa;f,Vesper Libre;f,Meow Script;h,Rouge Script;h,ZCOOL QingKe HuangYou;s,Birthstone;h,Encode Sans Semi Condensed;s,Baloo Bhaijaan 2;d,Noto Sans Thai Looped;s,Fauna One;f,Carrois Gothic;s,Baloo Tamma 2;d,Average;f,Monomaniac One;s,Rakkas;d,Voces;s,Baloo Bhai 2;d,Mansalva;h,Zalando Sans SemiExpanded;s,Mukta Mahee;s,Nova Mono;m,Gabriela;f,Bungee Spice;d,Baloo Chettan 2;d,Henny Penny;d,Asar;f,Aguafina Script;h,Poly;f,Metamorphous;d,Manjari;s,IM Fell DW Pica;f,Hahmlet;f,Croissant One;d,Battambang;d,Boldonse;d,Slackey;d,Pompiere;d,Rasa;f,Quando;f,Inknut Antiqua;f,Noto Sans Ol Chiki;s,Tienne;f,Rochester;h,Rambla;s,Encode Sans Semi Expanded;s,Platypi;f,Libre Barcode 39 Extended Text;d,B612 Mono;m,Kurale;f,Asul;f,Aref Ruqaa;f,Miriam Libre;s,Contrail One;d,Qwigley;h,Cherry Bomb One;d,Xanh Mono;m,Fuzzy Bubbles;h,SUSE;s,Sunflower;s,Scheherazade New;f,Inclusive Sans;s,B612;s,Gowun Dodum;s,Coiny;d,Give You Glory;h,Mr De Haviland;h,Alike;f,Sue Ellen Francisco;h,Zen Kurenaido;s,Square Peg;h,Bungee Shade;d,Rubik Dirt;d,Coustard;f,Vibur;h,Vollkorn SC;f,Puritan;s,Mukta Vaani;s,David Libre;f,Hubot Sans;s,Walter Turncoat;h,TikTok Sans;s,Della Respira;f,Jaldi;s,Comic Relief;d,Zain;s,Baloo Paaji 2;d,Supermercado One;d,Arima;d,Holtwood One SC;f,Spectral SC;f,Piazzolla;f,Averia Sans Libre;d,Syne Mono;m,Galada;d,Gaegu;h,Denk One;s,Teachers;s,Freeman;d,Padauk;s,Bilbo Swash Caps;h,Fontdiner Swanky;d,Vast Shadow;f,League Script;h,Cutive;f,Voltaire;s,Expletus Sans;d,Rubik Doodle Shadow;d,Happy Monkey;d,Gurajada;s,Sansita Swashed;d,Prosto One;d,Noto Sans Symbols 2;s,Griffy;d,Martian Mono;m,Cambo;f,Allan;d,Capriola;s,Licorice;h,Jomhuria;d,Kelly Slab;d,Amarante;d,Modak;d,Tenali Ramakrishna;s,Shantell Sans;d,Sail;d,Thasadith;s,Euphoria Script;h,Nerko One;h,Fanwood Text;f,Redressed;h,Kufam;s,Noto Sans Lao;s,Bigshot One;d,Buenard;f,Grape Nuts;h,Montez;h,Doppio One;s,Rubik Glitch;d,Imprima;s,Waterfall;h,Original Surfer;d,Slabo 13px;f,Brawler;f,Numans;s,Charmonman;h,MonteCarlo;h,Viaoda Libre;d,Ysabeau Office;s,Crafty Girls;h,Road Rage;d,Nata Sans;s,Whisper;h,Stick No Bills;s,Mohave;s,Fasthand;d,Anta;s,Shippori Antique;s,Noto Serif Thai;f,McLaren;d,Carattere;h,Sunshiney;h,Delicious Handrawn;h,Moon Dance;h,Port Lligat Sans;s,Inder;s,Molengo;s,Orelega One;d,Bagel Fat One;d,Unkempt;d,Mallanna;s,Bakbak One;d,The Girl Next Door;h,Wendy One;s,Kalnia;f,Protest Strike;d,Frijole;d,Asta Sans;s,Julee;h,Gamja Flower;h,Wire One;s,Codystar;d,New Rocker;d,Aladin;d,Aoboshi One;f,Odibee Sans;d,Freehand;d,Prociono;f,Meie Script;h,Arya;s,Cherry Cream Soda;d,Iceberg;d,Oregano;d,Noto Serif Khojki;f,Fresca;s,Nosifer;d,Kaisei Tokumin;f,Lily Script One;d,Anek Malayalam;s,Song Myung;f,Kranky;d,Antic;s,Shojumaru;d,Atma;d,Just Me Again Down Here;h,Gluten;d,Balthazar;f,STIX Two Math;f,Doto;s,Elsie;d,Sansation;s,Modern Antiqua;d,Kablammo;d,Salsa;d,IM Fell Double Pica;f,Artifika;f,Bellota;d,Moul;d,Alan Sans;s,Suranna;f,Hi Melody;h,Solway;f,Grenze;f,Madimi One;s,Bona Nova;f,Abyssinica SIL;f,Train One;d,Nova Round;d,Dynalight;d,Nokora;s,Goblin One;d,Bonheur Royale;h,Mako;s,Loved by the King;h,Alike Angular;f,Sedgwick Ave;h,Mochiy Pop P One;s,Swanky and Moo Moo;h,WindSong;h,Federo;s,Patrick Hand SC;h,Shanti;s,M PLUS 1 Code;m,Reggae One;d,Sancreek;d,Rubik Bubbles;d,Atomic Age;d,The Nautigal;h,Monofett;m,Mozilla Text;s,Mina;s,Noto Serif HK;f,NTR;s,Ledger;f,Cherry Swash;d,Clicker Script;h,Poltawski Nowy;f,Esteban;f,Crushed;d,Habibi;f,Metal Mania;d,Luxurious Script;h,Tai Heritage Pro;f,Maiden Orange;f,IBM Plex Sans Devanagari;s,Long Cang;h,Edu SA Beginner;h,Ribeye;d,Sarpanch;s,Truculenta;s,Trade Winds;d,Jaro;s,Ysabeau SC;s,Peralta;f,Mooli;s,Dokdo;d,Alkatra;d,Kulim Park;s,Sumana;f,Solitreo;h,IM Fell French Canon;f,Zhi Mang Xing;h,Montaga;f,Reddit Mono;m,IM Fell DW Pica SC;f,IM Fell Great Primer;f,Mirza;f,Anaheim;s,Galindo;d,Noto Serif Tamil;f,Nova Flat;d,Diplomata;d,BIZ UDMincho;f,Chicle;d,Asset;d,Noto Sans Ethiopic;s,Cairo Play;s,Scope One;f,Noto Sans Linear A;s,Rosarivo;f,Gentium Book Plus;f,Trispace;s,Birthstone Bounce;h,Orienta;s,Life Savers;d,Jersey 10;d,Sulphur Point;s,Bitcount Grid Double;d,Protest Riot;d,Science Gothic;s,Gasoek One;s,Nova Oval;d,Genos;s,Baloo Tammudu 2;d,Anek Tamil;s,Manuale;f,Smythe;d,Stick;s,Amethysta;f,Iceland;d,Chau Philomene One;s,Raleway Dots;d,Kavoon;d,Nova Slim;d,Phudu;d,Sour Gummy;s,IM Fell Double Pica SC;f,Gayathri;s,Karantina;d,Kode Mono;m,Bitcount Single;d,Liter;s,Libre Barcode 128 Text;d,Yomogi;h,Edu TAS Beginner;h,Gugi;d,Faculty Glyphic;s,Kdam Thmor Pro;s,Baumans;d,Tauri;s,Libertinus Serif;f,IBM Plex Sans Thai Looped;s,Spicy Rice;d,Headland One;f,Delius Swash Caps;h,Lemon;d,Akaya Kanadaka;d,Miniver;d,Lavishly Yours;h,Kenia;d,Agdasima;s,Miltonian;d,Comme;s,Jolly Lodger;d,Mynerve;h,Sevillana;d,Baloo Bhaina 2;d,Macondo Swash Caps;d,Gemunu Libre;s,Overlock SC;d,Noto Serif Telugu;f,Londrina Outline;d,Imbue;f,Baskervville SC;f,Mozilla Headline;s,TASA Orbiter;s,IM Fell Great Primer SC;f,Badeen Display;d,East Sea Dokdo;h,Fenix;f,Short Stack;h,Sigmar;d,Carme;s,Victor Mono;m,Stack Sans Text;s,IM Fell French Canon SC;f,Caesar Dressing;d,Zilla Slab Highlight;f,Akronim;d,Medula One;d,Homenaje;s,Miltonian Tattoo;d,Gafata;s,Ranchers;d,Redacted;d,Eagle Lake;h,Lexend Mega;s,Astloch;d,Duru Sans;s,Libertinus Math;d,Khmer;s,Harmattan;s,Hibur Mono;m,Varta;s,Nova Cut;d,Pavanam;s,Beau Rivage;h,Dai Banna SIL;f,Ruthie;h,Freckle Face;d,Stylish;s,Ysabeau;s,Tiro Devanagari Sanskrit;f,Convergence;s,Gentium Plus;f,Emilys Candy;d,Nova Script;d,Vampiro One;d,Comforter;h,Notable;s,Winky Sans;s,Noto Sans Mende Kikakui;s,Kavivanar;h,Devonshire;h,Rationale;s,Averia Gruesa Libre;d,Belgrano;f,Handjet;d,Playwrite US Trad;h,Island Moments;h,Liu Jian Mao Cao;h,Fuggles;h,Akaya Telivigala;d,Cantora One;s,Strait;s,Borel;h,Srisakdi;d,Qahiri;s,Zen Tokyo Zoo;d,Fascinate Inline;d,Anek Gujarati;s,Alkalami;f,Buda;d,Single Day;d,Geom;s,Geomini;s,Sree Krushnadevaraya;f,Elms Sans;s,Edu VIC WA NT Hand;h,Fascinate;d,Rubik Scribble;d,Ballet;h,Milonga;d,Ceviche One;d,Underdog;d,Tac One;s,Odor Mean Chey;f,Smooch;h,Noto Sans Math;s,Dangrek;d,Imperial Script;h,Erica One;d,Anek Kannada;s,Content;d,Braah One;s,Unlock;d,Katibeh;d,Edu NSW ACT Cursive;h,Timmana;s,Barrio;d,Margarine;d,Stack Sans Headline;s,Jomolhari;f,Kapakana;h,Noto Serif Malayalam;f,Noto Music;s,Playwrite NZ Guides;h,Noto Sans Tai Viet;s,Noto Sans Buhid;s,Rum Raisin;s,BhuTuka Expanded One;f,Tiny5;s,Gupter;f,Mea Culpa;h,Stalemate;h,Passions Conflict;h,Hedvig Letters Sans;s,Gorditas;d,My Soul;h,Seymour One;s,Nabla;d,Benne;f,Yeon Sung;d,LXGW WenKai TC;h,Mystery Quest;d,Playwrite NO;h,Moderustic;s,Tillana;d,Playwrite DE Grund;h,Lovers Quarrel;h,Engagement;h,Chocolate Classical Sans;s,Noto Serif Kannada;f,Poor Story;d,Englebert;s,Bodoni Moda SC;f,Sura;f,Joan;f,Kaisei HarunoUmi;f,Junge;f,Amiri Quran;f,Paprika;d,Noto Serif Ahom;f,Mate SC;f,Sono;s,Lugrasimo;h,Suwannaphum;f,Playwrite IS;h,Cute Font;d,Sonsie One;d,Stint Ultra Condensed;f,Shippori Antique B1;s,Castoro Titling;d,Yuji Boku;f,National Park;s,Orbit;s,Stoke;f,Noto Serif Hebrew;f,Montserrat Underline;s,Carrois Gothic SC;s,Risque;d,Caramel;h,Ramaraja;f,Noto Sans Tagalog;s,Port Lligat Slab;f,Federant;d,Girassol;d,Shalimar;h,Cagliostro;s,Dorsa;s,Marhey;d,Text Me One;s,Flamenco;d,Libre Barcode EAN13 Text;d,Cactus Classical Serif;f,Playwrite CU;h,Manufacturing Consent;d,Spirax;d,Playpen Sans Arabic;h,Ravi Prakash;d,Simonetta;d,Autour One;d,Playwrite IN;h,Glass Antiqua;d,Climate Crisis;d,Festive;h,Linden Hill;f,Ysabeau Infant;s,Chilanka;h,Jacques Francois;f,Almendra SC;f,Lexend Tera;s,Keania One;d,Noto Sans Thaana;s,Inika;f,Send Flowers;h,Momo Trust Sans;s,Beiruti;s,Yaldevi;s,Siemreap;s,Akt;s,Sixtyfour;m,Gulzar;f,Momo Trust Display;s,Monomakh;d,Tiro Gurmukhi;f,Bilbo;h,Water Brush;h,Darumadrop One;d,Tiro Devanagari Marathi;f,Rubik Wet Paint;d,Bruno Ace;d,Noto Serif Lao;f,Gwendolyn;h,Cascadia Code;s,Tilt Prism;d,Stint Ultra Expanded;f,Encode Sans SC;s,Texturina;f,Tourney;d,Koh Santepheap;f,Bruno Ace SC;d,Rubik Moonrocks;d,Kotta One;f,Dekko;h,Foldit;d,Mogra;d,Condiment;h,Reem Kufi Fun;s,Offside;d,Huninn;s,Ranga;d,Wellfleet;f,Story Script;s,Jacquard 12;d,Farsan;d,Edu AU VIC WA NT Guides;h,Alumni Sans Pinstripe;s,Geostar Fill;d,Chathura;s,Ewert;d,SN Pro;s,Libertinus Sans;s,Kite One;s,Plaster;d,BJCree;f,Emblema One;d,Comforter Brush;h,Noto Sans Canadian Aboriginal;s,Anek Odia;s,Diphylleia;f,BBH Bartle;s,Libre Barcode 39 Extended;d,Noto Sans Samaritan;s,Jacques Francois Shadow;d,Atkinson Hyperlegible Mono;s,Bungee Hairline;d,Jim Nightshade;h,Playwrite VN Guides;h,Meera Inimai;s,Inspiration;h,WDXL Lubrifont JP N;s,Galdeano;s,Aref Ruqaa Ink;f,Romanesco;h,Smokum;d,Donegal One;f,Piedra;d,Vend Sans;s,Noto Sans Gothic;s,Praise;h,Nuosu SIL;s,Trykker;f,Luxurious Roman;d,Dr Sugiyama;h,Londrina Shadow;d,Playwrite GB S;h,Anek Gurmukhi;s,Big Shoulders Stencil;d,Miss Fajardose;h,Marko One;f,Noto Sans Sora Sompeng;s,Ruluko;s,Fleur De Leah;h,Arbutus;f,Intel One Mono;m,Annapurna SIL;f,Diplomata SC;d,Noto Serif Gujarati;f,Noto Sans Osmanya;s,Neonderthaw;h,Lakki Reddy;h,Fruktur;d,Playwrite AU NSW;h,Babylonica;h,Wittgenstein;f,Oi;d,Edu AU VIC WA NT Hand;h,Playwrite US Modern;h,Noto Serif Armenian;f,Noto Serif Khmer;f,Purple Purse;d,Sirin Stencil;d,GFS Neohellenic;s,Noto Sans Bhaiksuki;s,Elsie Swash Caps;d,Dhurjati;s,Joti One;d,Bungee Outline;d,Hubballi;s,Momo Signature;s,Noto Sans Syriac;s,Metal;d,Rubik Distressed;d,Peddana;f,Reem Kufi Ink;s,Revalia;d,Bacasime Antique;f,Noto Serif Sinhala;f,Felipa;h,Princess Sofia;h,Kumar One;d,Bubbler One;s,Bigelow Rules;d,Ancizar Serif;f,Gideon Roman;d,Playwrite IE;h,Tulpen One;d,Butcherman;d,Sahitya;f,Almendra Display;d,Micro 5;d,Updock;h,Mr Bedfort;h,Tiro Kannada;f,New Amsterdam;s,Mrs Sheppards;h,Sofadi One;d,Jersey 15;d,Kirang Haerang;d,Konkhmer Sleokchher;d,Tiro Telugu;f,Jersey 20;d,Alumni Sans Collegiate One;s,Rubik Pixels;d,Gidugu;s,Ribeye Marrow;d,Noto Sans Lao Looped;s,Chela One;d,Sassy Frass;h,Playwrite NZ Basic;h,Ponomar;d,Bitcount Prop Single;d,Passero One;d,Preahvihear;s,Grey Qo;h,Arsenal SC;s,Ubuntu Sans Mono;m,Sedan;f,Rubik Iso;d,Ancizar Sans;s,Stalinist One;d,Noto Sans Anatolian Hieroglyphs;s,Bitcount Grid Single;d,Ojuju;s,WDXL Lubrifont SC;s,Uchen;f,Noto Sans Tangsa;s,Bahiana;d,Rubik Spray Paint;d,Edu VIC WA NT Beginner;h,Pliant;s,Noto Sans Hanunoo;s,Alumni Sans Inline One;d,Londrina Sketch;d,Noto Serif Oriya;f,BioRhyme Expanded;f,Playwrite RO;h,Love Light;h,TASA Explorer;s,Rubik Gemstones;d,Iosevka Charon;m,Sekuya;d,Jersey 10 Charted;d,Bonbon;h,Hanalei Fill;d,Oldenburg;d,Shizuru;d,Lancelot;d,Noto Sans Javanese;s,Stack Sans Notch;s,Tsukimi Rounded;s,Lunasima;s,Rhodium Libre;f,Playwrite AU QLD;h,Noto Sans Adlam;s,Sedan SC;f,Cherish;h,Flavors;d,Lumanosimo;h,Snippet;s,Agu Display;d,Triodion;d,Chiron Hei HK;s,Molle;h,Noto Rashi Hebrew;f,Playwrite AU SA;h,Trochut;d,Noto Sans Hanifi Rohingya;s,Kolker Brush;h,Epunda Sans;s,Edu NSW ACT Foundation;h,Cascadia Mono;s,Grechen Fuemen;h,Noto Sans Batak;s,Kumar One Outline;d,Chenla;d,Rubik Vinyl;d,LXGW WenKai Mono TC;m,Sixtyfour Convergence;m,Bungee Tint;d,Cause;h,Cossette Texte;s,Twinkle Star;h,Zen Loop;d,Rubik Maze;d,Gidole;s,Blaka;d,Playwrite PL;h,Parastoo;f,Geist Pixel;d,Protest Guerrilla;d,Noto Serif Ethiopic;f,Vibes;d,Moulpali;s,Iansui;h,Playwrite CA;h,Playwrite AT;h,Rubik Puddles;d,Tiro Tamil;f,Big Shoulders Inline;d,Noto Sans Old Persian;s,Splash;h,Noto Sans Pahawh Hmong;s,Flow Rounded;d,Ga Maamli;d,Matemasie;s,Playwrite DK Loopet;h,Karla Tamil Inclined;s,Black And White Picture;d,Noto Sans Carian;s,Noto Serif Vithkuqi;f,M PLUS U;s,Jacquard 24;d,SUSE Mono;s,Flow Block;d,Workbench;m,Cossette Titre;s,WDXL Lubrifont TC;s,Noto Sans Kaithi;s,Kings;h,Alumni Sans SC;s,Rubik Beastly;d,Danfo;f,Butterfly Kids;h,Taprom;d,Are You Serious;h,Edu AU VIC WA NT Dots;h,Tagesschrift;d,Suravaram;f,Explora;h,Ruwudu;f,Rubik Glitch Pop;d,Playwrite HR;h,Amarna;s,Playwrite HU;h,Noto Sans Cypro Minoan;s,Noto Sans Shavian;s,Noto Serif Tangut;f,Noto Sans Glagolitic;s,Rubik 80s Fade;d,Combo;d,Chiron Sung HK;f,Noto Serif Tibetan;f,Noto Sans Coptic;s,Noto Sans Multani;s,BBH Bogle;s,Datatype;m,Redacted Script;d,Rubik Doodle Triangles;d,Langar;d,Playpen Sans Hebrew;h,Libertinus Mono;m,Noto Serif Balinese;f,Winky Rough;s,Ole;h,Noto Sans Balinese;s,Playpen Sans Deva;h,Rubik Burned;d,Bahianita;d,Noto Sans Mongolian;s,Palette Mosaic;d,Noto Sans Cherokee;s,Estonia;h,Phetsarath;s,LXGW Marker Gothic;s,Slackside One;h,Lilex;m,Snowburst One;d,Playwrite DK Uloopet;h,Petemoss;h,Labrada;f,Jacquarda Bastarda 9;d,Noto Serif Myanmar;f,Asimovian;s,Noto Serif Toto;f,Alyamama;f,Noto Sans Yi;s,Aubrey;d,Noto Serif Dogra;f,Bitcount;d,Noto Traditional Nushu;s,Coral Pixels;d,Kalnia Glaze;d,Noto Sans Marchen;s,Chokokutai;d,Playwrite IT Moderna;h,Rock 3D;d,Kedebideri;s,Playwrite NL;h,Noto Sans Vithkuqi;s,M PLUS Code Latin;s,UoqMunThenKhung;f,Geostar;d,Menbere;s,Noto Sans Runic;s,Ruge Boogie;h,Playwrite MX Guides;h,Noto Sans Duployan;s,Playwrite ZA;h,Noto Sans NKo;s,Noto Sans Nag Mundari;s,Noto Sans Old Italic;s,Noto Sans New Tai Lue;s,Tapestry;h,Rubik Microbe;d,Moirai One;d,Ingrid Darling;h,Noto Sans Nandinagari;s,Noto Serif Yezidi;f,BBH Hegarty;s,Iosevka Charon Mono;m,Noto Sans Sunuwar;s,Noto Sans Brahmi;s,Gajraj One;d,Noto Sans Takri;s,Noto Sans Old Turkic;s,Playwrite FR Moderne;h,Syne Tactile;d,Playwrite ID;h,Montenegrin Gothic One;f,Playwrite DE SAS;h,Miranda Sans;s,Puppies Play;h,Savate;s,Bitcount Prop Double Ink;d,Noto Sans Old Permic;s,Narnoor;s,Bpmf Huninn;s,Lisu Bosa;f,Playwrite BE VLG;h,Rubik Broken Fax;d,Edu AU VIC WA NT Pre;h,Rubik Marker Hatch;d,Playwrite MX;h,Edu SA Hand;h,Rubik Maps;d,Noto Sans Syriac Eastern;s,Noto Sans Egyptian Hieroglyphs;s,Playwrite ES;h,Playwrite VN;h,Noto Sans Adlam Unjoined;s,Edu QLD Beginner;h,Moo Lah Lah;d,Grandiflora One;f,Tirra;s,Noto Serif Makasar;f,Saira Stencil;d,Playwrite AU VIC;h,Betania Patmos;h,Gveret Levin;h,Noto Sans Old Hungarian;s,Noto Sans Medefaidrin;s,Bitcount Ink;d,Noto Serif Dives Akuru;f,Playpen Sans Thai;h,Mingzat;s,Hanalei;d,Playwrite AU TAS;h,Playwrite PT;h,Noto Sans Avestan;s,Noto Sans Mahajani;s,Linefont;d,Hind Mysuru;s,Epunda Slab;f,Noto Sans Bamum;s,Estedad;s,Namdhinggo;f,Noto Serif Khitan Small Script;f,Jacquard 12 Charted;d,Noto Sans Lydian;s,Playwrite GB J;h,Exile;d,Bytesized;s,Noto Znamenny Musical Notation;s,Sankofa Display;s,Noto Sans Palmyrene;s,Karla Tamil Upright;s,Sirivennela;s,Yuji Hentaigana Akari;h,Maname;f,Noto Sans Grantha;s,Blaka Hollow;d,Noto Sans Tifinagh;s,Bitcount Single Ink;d,Noto Serif Gurmukhi;f,Libertinus Serif Display;d,Bitcount Grid Single Ink;d,Playwrite HR Lijeva;h,Jaini;d,Noto Sans Cham;s,Rubik Storm;d,Jaini Purva;d,Blaka Ink;d,Noto Sans Lisu;s,Playwrite NZ;h,Noto Sans Old North Arabian;s,Noto Serif Ottoman Siyaq;f,Bitcount Prop Double;d,Noto Sans Nabataean;s,Playwrite AR;h,Noto Sans Inscriptional Parthian;s,Noto Sans Osage;s,Noto Sans NKo Unjoined;s,Noto Sans Cuneiform;s,Allkin;d,Noto Sans Indic Siyaq Numbers;s,Rubik Lines;d,Shafarik;d,Noto Sans Tai Le;s,Playwrite SK;h,Finlandica Headline;s,Kay Pho Du;f,Finlandica Text;s,Noto Serif Hentaigana;f,Playwrite DE LA;h,Noto Sans Sundanese;s,Noto Sans Elbasan;s,Noto Sans Wancho;s,Noto Sans Khojki;s,Ponnala;d,Noto Sans Syloti Nagri;s,Warnes;d,Wavefont;d,Edu AU VIC WA NT Arrows;h,Yuyu;h,Micro 5 Charted;d,Noto Sans Meroitic;s,Matangi;s,Playwrite NG Modern;h,Playwrite US Trad Guides;h,Tuffy;s,Playwrite BE WAL;h,Playwrite CZ;h,Bitcount Prop Single Ink;d,Noto Serif NP Hmong;f,Noto Sans Zanabazar Square;s,Noto Sans Imperial Aramaic;s,Yarndings 20 Charted;d,Noto Sans Newa;s,Playwrite TZ;h,Edu NSW ACT Hand Pre;h,Libertinus Keyboard;d,Noto Sans Tai Tham;s,Yuyu Short;h,Bitcount Grid Double Ink;d,Padyakke Expanded One;f,Playwrite CO;h,Noto Sans Tirhuta;s,Noto Sans Miao;s,Playwrite PE;h,Bpmf Zihi Kai Std;s,Noto Serif Old Uyghur;f,Noto Sans Tamil Supplement;s,Edu QLD Hand;h,Noto Sans Inscriptional Pahlavi;s,Strichpunkt Sans;s,Noto Serif Todhri;f,Noto Sans Old South Arabian;s,Playwrite CO Guides;h,Playwrite CL;h,Noto Serif Grantha;f,Bpmf Iansui;h,Noto Sans Tagbanwa;s,Jacquard 24 Charted;d,Noto Sans Chakma;s,Playwrite ES Deco;h,Noto Sans Kawi;s,Noto Sans Buginese;s,Noto Sans Sogdian;s,Noto Sans Phoenician;s,Jersey 25 Charted;d,Noto Sans Sharada;s,Noto Sans Caucasian Albanian;s,Jersey 15 Charted;d,Playwrite AU VIC Guides;h,Alien Block;d,Edu VIC WA NT Hand Pre;h,Noto Sans Gunjala Gondi;s,Noto Sans Ugaritic;s,Noto Sans Hatran;s,Noto Sans Vai;s,Pochaevsk;d,Noto Sans Bassa Vah;s,Noto Sans Cypriot;s,Playwrite IN Guides;h,Noto Sans Mayan Numerals;s,Noto Sans SignWriting;s,Noto Sans Linear B;s,Playwrite PL Guides;h,Noto Sans Masaram Gondi;s,Noto Sans Syriac Western;s,Kanchenjunga;s,Playwrite PE Guides;h,Jersey 20 Charted;d,Noto Sans Rejang;s,Idiqlat;f,Noto Sans Deseret;s,Betania Patmos In;h,Noto Sans Kayah Li;s,Playwrite TZ Guides;h,Noto Sans Mro;s,Jacquarda Bastarda 9 Charted;d,Noto Sans Nushu;s,Noto Sans Psalter Pahlavi;s,Noto Sans Elymaic;s,Noto Sans Modi;s,Betania Patmos GDL;h,Noto Sans Limbu;s,Yarndings 20;d,Noto Sans Ogham;s,Yuji Hentaigana Akebono;h,Noto Sans PhagsPa;s,Playwrite PT Guides;h,Playwrite IE Guides;h,Noto Sans Pau Cin Hau;s,Noto Sans Mandaic;s,Betania Patmos In GDL;h,Noto Sans Chorasmian;s,Playwrite BR;h,Playwrite NZ Basic Guides;h,Noto Sans Lepcha;s,Noto Sans Soyombo;s,Playwrite GB J Guides;h,Yarndings 12 Charted;d,Noto Sans Old Sogdian;s,Yarndings 12;d,Playwrite BR Guides;h,Noto Sans Kharoshthi;s,Playwrite IT Trad;h,Playwrite DE VA Guides;h,Playwrite FR Trad;h,Playwrite GB S Guides;h,Noto Sans Khudawadi;s,Playwrite DE Grund Guides;h,Noto Sans Saurashtra;s,Noto Sans Manichaean;s,Playwrite AR Guides;h,Noto Sans Siddham;s,Playwrite DE VA;h,Ramsina;f,Playwrite ES Deco Guides;h,Playwrite US Modern Guides;h,Playwrite NG Modern Guides;h,Playwrite AU TAS Guides;h,Playwrite CU Guides;h,Playwrite BE WAL Guides;h,Playwrite SK Guides;h,Playwrite AU SA Guides;h,Playwrite DK Uloopet Guides;h,Noto Sans Lycian;s,Playwrite IT Moderna Guides;h,Playwrite FR Trad Guides;h,Playwrite HU Guides;h,Playwrite IT Trad Guides;h,Playwrite RO Guides;h,Playwrite FR Moderne Guides;h,Playwrite AU NSW Guides;h,Playwrite DE LA Guides;h,Playwrite AT Guides;h,Playwrite ZA Guides;h,Playwrite CL Guides;h,Playwrite DK Loopet Guides;h,Playwrite ID Guides;h,Playwrite HR Guides;h,Playwrite NL Guides;h,Playwrite HR Lijeva Guides;h,Playwrite CA Guides;h,Playwrite IS Guides;h,Playwrite AU QLD Guides;h,Playwrite BE VLG Guides;h,Playwrite ES Guides;h,Playwrite CZ Guides;h,Playwrite NO Guides;h,Playwrite DE SAS Guides;h";
  const GF_ALL = GF_PACKED.split(",").map((entry) => {
    const cut = entry.lastIndexOf(";");
    return { name: entry.slice(0, cut), cat: entry.slice(cut + 1) };
  });
  const GF_CATEGORY = new Map(GF_ALL.map((f) => [f.name, f.cat]));

  /* ---- persisted bits: fonts you've used + your saved swatches ----
     Two sets, deliberately: `loadedFonts` is everything we've pulled a stylesheet for
     this session, previews included. `pickedFonts` is only what you actually applied
     to text — that's the one that persists, so scrolling past 1,942 previews doesn't
     end up re-injecting 1,942 links on every reload. */
  const loadedFonts = new Set();
  const pickedFonts = new Set();
  function injectFontLink(family) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=" + family.trim().replace(/\s+/g, "+") + ":wght@400;700&display=swap";
    document.head.appendChild(link);
  }
  function ensureFontLoaded(family) {
    if (!family || PAGE_FONTS.has(family) || loadedFonts.has(family)) return;
    loadedFonts.add(family);
    injectFontLink(family);
  }
  function rememberFont(family) {
    ensureFontLoaded(family);
    if (PAGE_FONTS.has(family) || pickedFonts.has(family)) return;
    pickedFonts.add(family);
    try { localStorage.setItem(FONTS_KEY, JSON.stringify([...pickedFonts])); }
    catch (_) { window.pjToast?.("couldn't save that font choice"); }
  }
  // boot: re-inject links for anything picked before, so saved notes render their font right after reload
  try {
    const saved = JSON.parse(localStorage.getItem(FONTS_KEY) || "[]");
    if (Array.isArray(saved)) saved.forEach((f) => {
      if (typeof f === "string" && !PAGE_FONTS.has(f)) { pickedFonts.add(f); ensureFontLoaded(f); }
    });
  } catch (_) {}

  /* ---- color read: the selection's computed rgb() → the hex we hand the picker ---- */
  function rgbToHex(r, g, b) { return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join(""); }
  function rgbStringToHex(rgbStr) {
    const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(rgbStr || "");
    return m ? rgbToHex(+m[1], +m[2], +m[3]) : "#ff6ec7";
  }

  /* ---- live state ---- */
  let pillEl = null, fontMenuEl = null;
  let pillFontBtn = null, pillColorBtn = null, pillSizeInput = null;
  let colorPopMine = false; // did WE (the text pill) open the shared PJColorPicker? Other tools
  //                           (canvas bg, swatch) share the same singleton — our dismissal handlers
  //                           must NOT close a picker we didn't open, or their pickers snap shut.
  let savedRange = null, savedEditable = null;
  let uiPointerDown = false;
  let fontSearchEl = null, fontListEl = null, fontEmptyEl = null;
  let fontObserver = null, fontCat = "all";

  /* ---- selection helpers ---- */
  function editableAncestor(node) {
    if (!node) return null;
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    return el && el.closest ? el.closest(EDITABLE_SELECTOR) : null;
  }
  function anchorElementNode() {
    if (!savedRange) return savedEditable;
    let node = savedRange.startContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
    return node || savedEditable;
  }
  function firstFamily(fontFamilyStr) {
    const raw = (fontFamilyStr || "").split(",")[0].trim().replace(/^["']|["']$/g, "");
    return raw || "Fredoka";
  }

  /* ---- last-used canvas-text style ----
     Whenever font / size / color is applied to a canvas text tile (.board-text__text),
     stash it so the text tool can seed the NEXT text tile with the same look.
     agentboard.js reads this back through window.PJTextStyle. ---- */
  const TEXTSTYLE_KEY = "pj_textstyle_v1";
  function rememberCanvasTextStyle() {
    if (!savedEditable || !savedEditable.classList || !savedEditable.classList.contains("board-text__text")) return;
    const node = anchorElementNode();
    if (!node) return;
    const cs = getComputedStyle(node);
    const size = Math.round(parseFloat(cs.fontSize) || 0);
    try {
      localStorage.setItem(TEXTSTYLE_KEY, JSON.stringify({
        font: firstFamily(cs.fontFamily),
        size: size || undefined,
        color: rgbStringToHex(cs.color),
      }));
    } catch (_) {}
  }
  // CRITICAL: execCommand silently no-ops unless the contenteditable is actually focused —
  // always refocus it and restore the saved range before touching a command.
  function restoreRange() {
    if (!savedEditable || !savedRange) return false;
    savedEditable.focus({ preventScroll: true });
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedRange);
    return true;
  }
  // re-clone the selection at flyout-open time — the freshest defensible range
  // (the 80ms selectionchange debounce means savedRange can lag a beat behind)
  function snapshotSelection() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed) return;
    const a = editableAncestor(sel.anchorNode);
    if (a && a === editableAncestor(sel.focusNode)) {
      savedEditable = a;
      savedRange = sel.getRangeAt(0).cloneRange();
    }
  }

  function armUIRoot(el) {
    el.addEventListener("pointerdown", () => { uiPointerDown = true; }, true);
  }
  ["pointerup", "pointercancel"].forEach((t) =>
    window.addEventListener(t, () => { setTimeout(() => { uiPointerDown = false; }, 0); }, true)
  );
  function isUIActive() {
    if (uiPointerDown) return true;
    const ae = document.activeElement;
    // the color popover is the shared PJColorPicker (its own DOM) — match by class
    if (ae && ae.closest && ae.closest(".pj-colorpop")) return true;
    return !!((pillEl && pillEl.contains(ae)) || (fontMenuEl && fontMenuEl.contains(ae)));
  }

  /* ============================================================
     THE PILL — bold/italic/underline/strike, size, font, color
     ============================================================ */
  function ensurePillBuilt() { if (!pillEl) buildPill(); }
  function buildPill() {
    pillEl = document.createElement("div");
    pillEl.className = "text-pill";
    pillEl.hidden = true;
    pillEl.style.zIndex = "90";
    pillEl.setAttribute("role", "toolbar");
    pillEl.setAttribute("aria-label", "text formatting");
    pillEl.innerHTML =
      `<button type="button" class="text-pill__btn" data-cmd="bold" aria-pressed="false" aria-label="bold" title="bold">B</button>` +
      `<button type="button" class="text-pill__btn" data-cmd="italic" aria-pressed="false" aria-label="italic" title="italic">I</button>` +
      `<button type="button" class="text-pill__btn" data-cmd="underline" aria-pressed="false" aria-label="underline" title="underline">U</button>` +
      `<button type="button" class="text-pill__btn" data-cmd="strikeThrough" aria-pressed="false" aria-label="strikethrough" title="strikethrough">S</button>` +
      `<span class="text-pill__sep"></span>` +
      `<button type="button" class="text-pill__size" data-dir="-1" aria-label="smaller text" title="smaller">−</button>` +
      `<input type="text" class="text-pill__sizeval" inputmode="numeric" autocomplete="off" spellcheck="false" aria-label="font size" title="font size (type a number)" value="16">` +
      `<button type="button" class="text-pill__size" data-dir="1" aria-label="bigger text" title="bigger">+</button>` +
      `<span class="text-pill__sep"></span>` +
      `<button type="button" class="text-pill__font" aria-haspopup="true" aria-expanded="false" aria-label="font">font</button>` +
      `<button type="button" class="text-pill__color" aria-haspopup="true" aria-expanded="false" aria-label="text color"></button>`;
    document.body.appendChild(pillEl);

    pillFontBtn = pillEl.querySelector(".text-pill__font");
    pillColorBtn = pillEl.querySelector(".text-pill__color");
    pillSizeInput = pillEl.querySelector(".text-pill__sizeval");

    // the size readout is editable: type a px value, Enter/blur to apply, ↑/↓ to nudge.
    // it's the ONE control we let take focus (buttons are preventDefault'd to keep the
    // editable focused) — applySizePx owns its own range and never needs the live
    // selection, so losing editable focus while typing here is harmless.
    pillSizeInput.addEventListener("focus", () => pillSizeInput.select());
    pillSizeInput.addEventListener("input", () => {
      const cleaned = pillSizeInput.value.replace(/[^\d]/g, "").slice(0, 3);
      if (cleaned !== pillSizeInput.value) pillSizeInput.value = cleaned;
    });
    pillSizeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); commitSizeInput(); pillSizeInput.blur(); return; }
      if (e.key === "Escape") { e.preventDefault(); refreshPillState(); pillSizeInput.blur(); return; }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const base = parseInt(pillSizeInput.value, 10);
        const cur = isNaN(base) ? currentFontSizePx(anchorElementNode()) : base;
        pillSizeInput.value = clampSize(cur + (e.key === "ArrowUp" ? 1 : -1));
        commitSizeInput();
      }
    });
    pillSizeInput.addEventListener("blur", () => commitSizeInput());

    armUIRoot(pillEl);
    // pointerdown on any pill button is prevented so focus never leaves the editable in the first place
    pillEl.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
    pillEl.addEventListener("click", (e) => {
      const cmdBtn = e.target.closest("[data-cmd]");
      if (cmdBtn) { runStyleCmd(cmdBtn.dataset.cmd); return; }
      const sizeBtn = e.target.closest(".text-pill__size");
      if (sizeBtn) { stepSize(+sizeBtn.dataset.dir); return; }
      if (e.target.closest(".text-pill__font")) { toggleFontMenu(); return; }
      if (e.target.closest(".text-pill__color")) { toggleColorPop(); return; }
    });
  }

  function positionPill() {
    if (!pillEl || !savedRange) return;
    const rect = savedRange.getBoundingClientRect();
    const touch = matchMedia("(hover: none)").matches; // dodge the OS selection bubble on touch
    const margin = 8;
    pillEl.style.visibility = "hidden";
    pillEl.hidden = false; // needs a layout box to measure — invisible, not display:none, so no flash
    const w = pillEl.offsetWidth, h = pillEl.offsetHeight;
    let left = rect.left + rect.width / 2 - w / 2;
    let top = touch ? rect.bottom + 8 : rect.top - 8 - h;
    left = Math.max(margin, Math.min(left, innerWidth - w - margin));
    top = Math.max(margin, Math.min(top, innerHeight - h - margin));
    pillEl.style.left = left + "px";
    pillEl.style.top = top + "px";
    pillEl.style.visibility = "";
  }

  function refreshPillState() {
    if (!pillEl) return;
    ["bold", "italic", "underline", "strikeThrough"].forEach((cmd) => {
      const btn = pillEl.querySelector(`[data-cmd="${cmd}"]`);
      if (!btn) return;
      let on = false;
      try { on = document.queryCommandState(cmd); } catch (_) {}
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const node = anchorElementNode();
    if (node) {
      const cs = getComputedStyle(node);
      pillFontBtn.textContent = firstFamily(cs.fontFamily);
      pillColorBtn.style.background = cs.color;
      // don't clobber what the user is mid-typing into the readout
      if (pillSizeInput && document.activeElement !== pillSizeInput) {
        pillSizeInput.value = Math.round(parseFloat(cs.fontSize) || 16);
      }
    }
  }

  function showPill() {
    ensurePillBuilt();
    positionPill();
    refreshPillState();
  }
  function hidePill() { if (pillEl) pillEl.hidden = true; }

  function runStyleCmd(cmd) {
    if (!restoreRange()) return;
    document.execCommand(cmd);
    const sel = window.getSelection();
    if (sel.rangeCount) savedRange = sel.getRangeAt(0).cloneRange();
    refreshPillState();
  }

  /* ---- size stepper ----
     Applies a real px <span> straight onto a range the pill OWNS (wrapRangeDirect),
     never through execCommand on the live selection. That old path was
     direction-dependent in WebKit: a left-to-right highlight left innerHTML
     changed-but-wrong (a nested span kept shadowing the new wrapper), so the
     "did innerHTML change?" fallback guard never tripped and the size didn't
     actually move — right-to-left happened to dodge it. Owning the range
     sidesteps selection direction entirely, and is also what lets the editable
     readout apply while the contenteditable is un-focused (you're typing in it). ---- */
  function currentFontSizePx(node) { return node ? (parseFloat(getComputedStyle(node).fontSize) || 16) : 16; }
  function clampSize(px) { return Math.max(6, Math.min(200, Math.round(px) || 16)); }
  // next size for − / + : hop to the neighbouring ladder rung, or nudge a custom
  // (off-ladder) size by a small step so a typed 100 doesn't snap down to the ladder.
  function steppedSize(cur, dir) {
    if (dir > 0) {
      for (const v of SIZE_LADDER) if (v > cur + 0.5) return v;
      return clampSize(cur + 4);
    }
    for (let i = SIZE_LADDER.length - 1; i >= 0; i--) if (SIZE_LADDER[i] < cur - 0.5) return SIZE_LADDER[i];
    return clampSize(cur - 2);
  }
  function applySizePx(px) {
    if (!savedEditable || !savedRange || savedRange.collapsed) return;
    const work = savedRange.cloneRange(); // our own range — no dependence on the live selection or its direction
    const before = savedEditable.innerHTML;
    const created = wrapRangeDirect(work, "fontSize", clampSize(px) + "px");
    if (savedEditable.innerHTML !== before) {
      savedEditable.dispatchEvent(new Event("input", { bubbles: true })); // manual surgery → nudge the board to save
    }
    reselectSpans(created);
    rememberCanvasTextStyle();
    refreshPillState();
    positionPill();
  }
  function stepSize(dir) {
    if (!savedEditable || !savedRange || savedRange.collapsed) return;
    const cur = currentFontSizePx(anchorElementNode());
    const px = steppedSize(cur, dir);
    if (Math.round(px) === Math.round(cur)) return; // nowhere to go
    applySizePx(px);
  }
  function commitSizeInput() {
    if (!pillSizeInput) return;
    const raw = parseInt(pillSizeInput.value, 10);
    const px = clampSize(isNaN(raw) ? currentFontSizePx(anchorElementNode()) : raw);
    pillSizeInput.value = px;
    if (px === Math.round(currentFontSizePx(anchorElementNode()))) return; // no change → no surgery (Enter→blur stays idempotent)
    applySizePx(px);
  }

  /* ---- WKWebView-proof inline styling (color + font go through here) ----
     The desktop board runs in a macOS WKWebView, where the execCommand path is
     fragile in three stacked ways:
       · the boot-time styleWithCSS up top is a NO-OP there (WebKit ignores it
         until a real editing context has focus) — so re-assert it after
         restoreRange() has focused the editable;
       · without styleWithCSS, foreColor/fontName emit legacy <font> tags —
         those RENDER, but the boards' sanitizer (PJKit.sanitizeHtml — span-only
         style allowlist) strips them on blur→save, so the pick silently undoes
         itself. Normalize any <font> droppings into the <span> we meant;
       · execCommand can also flatly no-op on a programmatically-restored
         selection — detect "nothing changed" and hand-roll the span instead:
         stepSize()'s proven fontSize-"7" marker trick first, wrapping the
         extracted range directly as the last resort.
     Hand-rolled DOM surgery fires `input` so board.js/agentboard.js persist. */
  function styledSpan(prop, value) {
    const span = document.createElement("span");
    span.style[prop] = value;
    return span;
  }
  // scrub a style prop off every descendant of `host` so an ancestor wrapper's value
  // wins (inline styles on descendants beat the wrapper); unwrap spans left style-less.
  function scrubNestedProp(host, prop) {
    host.querySelectorAll("*").forEach((d) => {
      if (d.style && d.style[prop]) d.style[prop] = "";
      if (d.tagName === "SPAN" && d.style && !d.style.length && !d.className) {
        while (d.firstChild) d.parentNode.insertBefore(d.firstChild, d);
        d.remove();
      }
    });
  }
  function swapFontTags(selector, prop, value) {
    const created = [];
    savedEditable.querySelectorAll(selector).forEach((f) => {
      const span = styledSpan(prop, value);
      while (f.firstChild) span.appendChild(f.firstChild);
      f.replaceWith(span);
      created.push(span);
    });
    return created;
  }
  /* last-resort application: operates DIRECTLY on a range we own — needs no
     document selection at all. Proven necessary in real WebKit (Playwright
     webkit repro): a failed execCommand there COLLAPSES the live selection,
     so any fallback that re-reads getSelection() no-ops vacuously. */
  function wrapRangeDirect(range, prop, value) {
    if (!range || range.collapsed) return [];
    let out = null;
    // slider drags commit dozens of times — if the range is exactly a span we
    // already wrapped, restyle it in place instead of nesting a doll per tick
    const c = range.commonAncestorContainer;
    const host = c.nodeType === Node.TEXT_NODE ? c.parentElement : c;
    if (host && host !== savedEditable && host.tagName === "SPAN" &&
        host.closest(EDITABLE_SELECTOR) && range.toString() === host.textContent) {
      host.style[prop] = value;
      out = host;
    } else {
      const span = styledSpan(prop, value);
      try {
        span.appendChild(range.extractContents()); // extractContents splits partial nodes correctly
        range.insertNode(span);
      } catch (_) { return []; }
      out = span;
    }
    // CRITICAL (webkit repro): a same-prop span left NESTED INSIDE keeps winning —
    // inline styles on descendants beat the wrapper — so the wrap read as a no-op.
    // Do what native execCommand does: scrub the prop off everything wrapped,
    // unwrapping spans left carrying no style at all.
    scrubNestedProp(out, prop);
    // extractContents can leave empty split-droppings behind — sweep them
    savedEditable.querySelectorAll("span:empty").forEach((s) => s.remove());
    return [out];
  }
  // DOM surgery can eat the live selection — reselect what we created (same idiom as stepSize)
  function reselectSpans(created) {
    const sel = window.getSelection();
    const lost = !sel.rangeCount || sel.getRangeAt(0).collapsed || !savedEditable.contains(sel.anchorNode);
    if (lost && created.length) {
      const r = document.createRange();
      r.selectNodeContents(created[0]);
      if (created.length > 1) r.setEndAfter(created[created.length - 1]);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    if (sel.rangeCount) savedRange = sel.getRangeAt(0).cloneRange();
  }
  function applyInlineStyle(prop, value, nativeCmd) {
    if (!savedEditable || !savedRange || savedRange.collapsed) return;
    const work = savedRange.cloneRange(); // OUR copy, taken before anything runs — focus hops can yank/collapse everything else
    const before = savedEditable.innerHTML;
    let created = [], surgery = false;
    restoreRange();
    // only trust the native path when the selection GENUINELY restored — WebKit
    // silently refuses when the editable can't take focus (note left edit mode
    // when the popover's hex/slider grabbed it) and then execCommand lies around
    const sel = window.getSelection();
    const live = !!(sel && sel.rangeCount && !sel.getRangeAt(0).collapsed && savedEditable.contains(sel.anchorNode));
    if (live) {
      try { document.execCommand("styleWithCSS", false, true); } catch (_) {} // there IS a focused editing context now — this one sticks
      try { document.execCommand(nativeCmd, false, value); } catch (_) {}
      // no styleWithCSS → legacy <font> output: convert to the sanitizer-safe span
      created = swapFontTags(nativeCmd === "foreColor" ? "font[color]" : "font[face]", prop, value);
      surgery = created.length > 0;
      if (savedEditable.innerHTML === before) {
        // the native command no-opped on a restored selection — marker trick next
        try { document.execCommand("fontSize", false, "7"); } catch (_) {}
        const marked = swapFontTags('font[size="7"]', prop, value);
        if (marked.length) { created = marked; surgery = true; }
      }
    }
    if (savedEditable.innerHTML === before) {
      // everything execCommand-shaped failed (or never had a live selection) —
      // wrap our own cloned range, zero dependence on the document selection
      created = wrapRangeDirect(work, prop, value);
      surgery = created.length > 0;
    }
    if (surgery && savedEditable.innerHTML !== before) {
      savedEditable.dispatchEvent(new Event("input", { bubbles: true })); // manual surgery → the board needs its own nudge to save
    }
    reselectSpans(created);
    refreshPillState();
  }

  /* ---- shared flyout positioning (font menu + color popover both float under a pill button) ---- */
  function positionFlyout(el, anchorBtn) {
    const r = anchorBtn.getBoundingClientRect();
    const margin = 8;
    el.style.visibility = "hidden";
    el.hidden = false;
    const w = el.offsetWidth, h = el.offsetHeight;
    let left = r.left;
    let top = r.bottom + 6;
    left = Math.max(margin, Math.min(left, innerWidth - w - margin));
    top = Math.max(margin, Math.min(top, innerHeight - h - margin));
    el.style.left = left + "px";
    el.style.top = top + "px";
    el.style.visibility = "";
  }

  /* ============================================================
     FONT MENU
     ============================================================ */
  function ensureFontMenuBuilt() { if (!fontMenuEl) buildFontMenu(); }
  const CAT_LABELS = { all: "all", s: "sans", f: "serif", d: "display", h: "hand", m: "mono" };
  function buildFontMenu() {
    fontMenuEl = document.createElement("div");
    fontMenuEl.className = "pj-fontmenu";
    fontMenuEl.hidden = true;
    fontMenuEl.style.zIndex = "91";
    fontMenuEl.setAttribute("role", "menu");
    fontMenuEl.setAttribute("aria-label", "fonts");

    // your nine first, then the rest of the catalogue in popularity order
    const pinned = new Set(PINNED_FONTS);
    const rows = PINNED_FONTS
      .map((name) => ({ name, cat: GF_CATEGORY.get(name) || "d", pin: true }))
      .concat(GF_ALL.filter((f) => !pinned.has(f.name)));
    const item = (f) =>
      `<button type="button" class="pj-fontmenu__item${f.pin ? " is-pinned" : ""}" data-font="${f.name}" data-cat="${f.cat}" role="menuitem">${f.name}</button>`;
    const chip = ([cat, label]) =>
      `<button type="button" class="pj-fontmenu__chip${cat === "all" ? " is-on" : ""}" data-cat="${cat}">${label}</button>`;
    fontMenuEl.innerHTML =
      `<div class="pj-fontmenu__head">` +
        `<input type="search" class="pj-fontmenu__search" placeholder="search ${GF_ALL.length} fonts" aria-label="search fonts">` +
        `<div class="pj-fontmenu__chips">${Object.entries(CAT_LABELS).map(chip).join("")}</div>` +
      `</div>` +
      `<div class="pj-fontmenu__list">${rows.map(item).join("")}</div>` +
      `<div class="pj-fontmenu__empty" hidden>no font by that name</div>`;
    document.body.appendChild(fontMenuEl);

    fontSearchEl = fontMenuEl.querySelector(".pj-fontmenu__search");
    fontListEl = fontMenuEl.querySelector(".pj-fontmenu__list");
    fontEmptyEl = fontMenuEl.querySelector(".pj-fontmenu__empty");

    /* Rendering every preview up front would mean 1,942 stylesheet injections the
       moment you open the menu, which wedges the app. So a row stays unstyled until
       it's actually scrolled into view, then pulls its own font once and stops watching. */
    fontObserver = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const name = e.target.dataset.font;
        ensureFontLoaded(name);
        e.target.style.fontFamily = `'${name}',sans-serif`;
        fontObserver.unobserve(e.target);
      }
    }, { root: fontListEl, rootMargin: "220px" });
    fontListEl.querySelectorAll(".pj-fontmenu__item").forEach((b) => fontObserver.observe(b));

    armUIRoot(fontMenuEl);
    fontMenuEl.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
    fontMenuEl.addEventListener("click", (e) => {
      const chipBtn = e.target.closest(".pj-fontmenu__chip");
      if (chipBtn) {
        fontCat = chipBtn.dataset.cat;
        fontMenuEl.querySelectorAll(".pj-fontmenu__chip").forEach((c) => c.classList.toggle("is-on", c === chipBtn));
        filterFontMenu();
        return;
      }
      const btn = e.target.closest(".pj-fontmenu__item");
      if (btn) pickFont(btn.dataset.font);
    });
    fontSearchEl.addEventListener("input", filterFontMenu);
    fontSearchEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.stopPropagation(); closeFontMenu(); return; }
      if (e.key === "Enter") { // enter takes the top hit — type "bebas", hit enter, done
        const first = fontListEl.querySelector(".pj-fontmenu__item:not([hidden])");
        if (first) { e.preventDefault(); pickFont(first.dataset.font); }
      }
    });
  }
  function filterFontMenu() {
    if (!fontListEl) return;
    const q = (fontSearchEl.value || "").trim().toLowerCase();
    let shown = 0;
    fontListEl.querySelectorAll(".pj-fontmenu__item").forEach((b) => {
      const hit = (fontCat === "all" || b.dataset.cat === fontCat) &&
                  (!q || b.dataset.font.toLowerCase().includes(q));
      b.hidden = !hit;
      if (hit) shown++;
    });
    fontEmptyEl.hidden = shown > 0;
    fontListEl.scrollTop = 0;
  }
  function markCurrentFont() {
    if (!fontMenuEl) return;
    const node = anchorElementNode();
    const current = node ? firstFamily(getComputedStyle(node).fontFamily).toLowerCase() : "";
    fontMenuEl.querySelectorAll(".pj-fontmenu__item").forEach((b) =>
      b.classList.toggle("is-current", b.dataset.font.toLowerCase() === current)
    );
  }
  function toggleFontMenu() {
    closeColorPop();
    ensureFontMenuBuilt();
    if (!fontMenuEl.hidden) { closeFontMenu(); return; }
    snapshotSelection(); // opening = the range we must style, frozen now
    positionFlyout(fontMenuEl, pillFontBtn);
    pillFontBtn.setAttribute("aria-expanded", "true");
    markCurrentFont();
    fontSearchEl.focus(); // isUIFocused() already counts the menu as ours, so this won't drop the selection
  }
  function closeFontMenu() {
    if (!fontMenuEl) return;
    fontMenuEl.hidden = true;
    if (fontSearchEl) { // reopen clean rather than mid-search
      fontSearchEl.value = "";
      fontCat = "all";
      fontMenuEl.querySelectorAll(".pj-fontmenu__chip").forEach((c) => c.classList.toggle("is-on", c.dataset.cat === "all"));
      filterFontMenu();
    }
    pillFontBtn && pillFontBtn.setAttribute("aria-expanded", "false");
  }
  function pickFont(family) {
    rememberFont(family); // load it and remember it, so this note still renders right after a reload
    applyInlineStyle("fontFamily", family, "fontName"); // WKWebView-proof — see the helper above
    rememberCanvasTextStyle();
    closeFontMenu();
  }

  /* ============================================================
     COLOR — the swatch opens the shared PJColorPicker (colorpicker.js).
     We freeze the selection, hand the picker the current color, and apply
     whatever it hands back live via applyInlineStyle. All the wheel / slider
     / hex / eyedropper / palette machinery lives in the component now.
     ============================================================ */
  function toggleColorPop() {
    closeFontMenu();
    if (!window.PJColorPicker) return; // colorpicker.js not loaded — swatch is a no-op
    if (PJColorPicker.isOpen()) { PJColorPicker.close(); return; } // toggle: close whatever's open
    snapshotSelection(); // opening = the range we must style, frozen now
    const node = anchorElementNode();
    const hex = node ? rgbStringToHex(getComputedStyle(node).color) : "#ff6ec7";
    PJColorPicker.open({
      anchor: pillColorBtn,
      color: hex,
      onChange: (h) => {
        applyInlineStyle("color", h, "foreColor"); // WKWebView-proof — see the helper above
        pillColorBtn.style.background = h;
        rememberCanvasTextStyle();
      },
      onClose: () => { colorPopMine = false; }, // picker closed (any reason) — we no longer own it
    });
    colorPopMine = true; // we opened it — now our dismissal handlers may close it
  }
  function closeColorPop() {
    // only close the shared picker if WE opened it — never yank another tool's picker shut
    if (colorPopMine && window.PJColorPicker) PJColorPicker.close();
  }

  /* ============================================================
     SELECTION TRACKING + DISMISSAL
     ============================================================ */
  function maybeHideAll() {
    if (isUIActive()) return; // don't yank the UI out from under an in-progress interaction (e.g. dragging a slider)
    closeColorPop();
    closeFontMenu();
    hidePill();
  }

  let scheduled = false;
  document.addEventListener("selectionchange", () => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; handleSelectionChange(); }, 80);
  });
  function handleSelectionChange() {
    if (uiPointerDown) return; // a click/drag on our own UI is mid-gesture — don't reread selection under it
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) { maybeHideAll(); return; }
    const a = editableAncestor(sel.anchorNode);
    const f = editableAncestor(sel.focusNode);
    if (!a || a !== f) { maybeHideAll(); return; }
    savedEditable = a;
    savedRange = sel.getRangeAt(0).cloneRange();
    showPill();
  }

  // Escape closes one layer at a time: popover, then menu, then the pill itself.
  // The color popover swallows its own Escape first (PJColorPicker registers its
  // handler before us and stopImmediatePropagation's), so by the time we run the
  // popover is already handled — we cover the font menu + the pill.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (fontMenuEl && !fontMenuEl.hidden) { e.stopPropagation(); closeFontMenu(); return; }
    if (pillEl && !pillEl.hidden) { e.stopPropagation(); hidePill(); }
  }, true);

  // ⌘/Ctrl + B / I / U while editing a board note, todo row, or canvas text → the SAME
  // bold/italic/underline the pill's buttons apply (runStyleCmd → span output, sanitizer-safe,
  // persisted), instead of the browser's native <b>/<u> that the span-only sanitizer strips on
  // save. Scoped to OUR editables — anywhere else, the browser keeps its native shortcut.
  document.addEventListener("keydown", (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const cmd = { b: "bold", i: "italic", u: "underline" }[e.key.toLowerCase()];
    if (!cmd) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const a = editableAncestor(range.startContainer);
    if (!a) return; // caret isn't in a board editable — leave the browser's shortcut alone
    e.preventDefault();
    savedEditable = a;
    savedRange = range.cloneRange(); // apply to the LIVE selection (or toggle typing-style at a bare caret)
    runStyleCmd(cmd);
    showPill(); // surface/refresh the pill so B/I/U reads pressed
  }, true);

  // a pointerdown anywhere outside our own UI closes the menus, and the pill too once the selection's gone
  document.addEventListener("pointerdown", (e) => {
    const inPill = pillEl && pillEl.contains(e.target);
    const inMenu = fontMenuEl && fontMenuEl.contains(e.target);
    const inPop = !!(e.target.closest && e.target.closest(".pj-colorpop")); // shared PJColorPicker DOM
    if (inPill || inMenu || inPop) return;
    closeFontMenu();
    closeColorPop();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) hidePill();
  }, true);

  // the anchor moved — reposition the pill, and just close any open flyout (its trigger moved too)
  window.addEventListener("scroll", () => {
    if (pillEl && !pillEl.hidden) positionPill();
    closeFontMenu();
    closeColorPop();
  }, { passive: true, capture: true });
  window.addEventListener("resize", () => {
    if (pillEl && !pillEl.hidden) positionPill();
    closeFontMenu();
    closeColorPop();
  }, { passive: true });

  /* ---- the text tool's memory: last font/size/color used on canvas text.
     agentboard.js's stampText() reads this to seed a new text tile. ---- */
  window.PJTextStyle = {
    last() { try { return JSON.parse(localStorage.getItem(TEXTSTYLE_KEY) || "null"); } catch (_) { return null; } },
  };

  /* ---- one small debug handle, nothing else touches window ---- */
  window.__pjTextPill = {
    hide: () => { closeColorPop(); closeFontMenu(); hidePill(); },
    get savedEditable() { return savedEditable; },
  };
})();

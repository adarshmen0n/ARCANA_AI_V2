"""Adarsh's list of topics and their game worlds: universe -> region -> topic zone -> chapter -> mission.
A theme gives one of the two maps its own name, light, sky, ground, weather, landmarks and signs (arcana/world/theme.js draws them)."""
import collections
import re

# region: (its name, subjects)
REGIONS = {"nature": "Natureverse", "science": "Scientia", "maths": "Numberland", "history": "Timekeeper's Realm", "geo": "Terra Explorer", "civic": "Civilization City", "story": "Storyverse", "cyber": "Cyberverse",
           "art": "Creativia", "music": "Melodia", "sport": "Champion's World", "mind": "Mindverse", "space": "Galactic Frontier"}
STYLES = ("natural", "garden", "desert", "snow", "ember", "aqua", "smog", "storm", "cosmos", "cyber", "heritage", "pastel", "stage", "lab", "field")
MARKS = ("tree", "pyramid", "temple", "castle", "tower", "dome", "gopuram", "book", "gear", "atom", "helix", "planet", "servers", "coil", "magnet", "windmill", "lighthouse", "goal", "arch", "easel", "note", "drum", "scales", "coin", "cubes", "triangle", "crystal", "flask", "robot", "flags", "hourglass", "globe", "volcano", "brain", "cross", "trophy", "cell", "lens", "chimney", "stairs", "maze", "bars", "clocktower", "mask", "bulb", "tent")
# subject | topic | name of the world | emoji | map (w or c) | look | landmarks | signs on the cubes | words that give it away
TABLE = """
nature|Environmental Science
Forest and wildlife|Dense Forest Kingdom|🌳|w|natural|tree tent|🌳 🦌 🌿|forest forests wildlife jungle trees timber deforestation
Ecosystems|Ecosystem Island|🌎|w|garden|globe tree|🌿 🐇 🦊|ecosystem ecosystems producer consumer decomposer biotic abiotic
Water resources|Water World|💧|w|aqua|lighthouse crystal|💧 🌊 🚰|groundwater irrigation dam dams rainwater harvesting water
Pollution|Pollution City|🏭|c|smog|chimney gear|🏭 ♻️ 😷|pollution pollutants smog sewage plastic contamination
Natural resources|Resource Mountains|⛰️|w|heritage|crystal windmill|⛏️ 🪵 ⛰️|resources renewable minerals fossil fuels coal
Climate and weather|Weather Station|🌦️|w|storm|windmill globe|🌧️ 🌡️ 💨|weather humidity rainfall temperature forecast cyclone
Conservation|Eco Protection Zone|♻️|w|garden|tree windmill|♻️ 🌱 🛡️|conservation endangered sanctuary biodiversity protect reserve
Farming|Farming Village|🌾|w|field|windmill flags|🌾 🚜 🌱|farming agriculture crop crops soil fertilizer irrigation harvest
science|Biology
Human body|Human Body City|🫀|c|lab|cross cell|🫀 🫁 🦴|heart lungs kidney organ organs digestion skeleton blood muscle nervous
Cells|Microscopic Cell World|🦠|c|pastel|cell lens|🧫 🔬 🦠|cell cells nucleus mitochondria cytoplasm membrane organelle
DNA and genetics|Genetic Laboratory|🧬|c|lab|helix flask|🧬 A T|dna gene genes genetics chromosome heredity mutation rna
Microorganisms|Microbe Kingdom|🧫|c|pastel|cell flask|🦠 🧫 🔬|bacteria virus viruses fungi microbe microorganisms protozoa
Plants|Botanical Garden|🌱|w|garden|tree cell|🌱 🌸 🍃|plant plants photosynthesis leaf root stem flower pollination chlorophyll
Animals|Wildlife Sanctuary|🐾|w|natural|tent tree|🐾 🦁 🐘|animal animals mammal reptile bird birds predator prey species
Evolution|Evolution Island|🦕|w|heritage|stairs volcano|🦕 🐒 🧬|evolution darwin natural selection ancestor fossils adaptation
Reproduction|Life Science Laboratory|🧬|c|lab|cell helix|🥚 🌱 🧬|reproduction gamete fertilisation fertilization zygote embryo
science|Chemistry
Elements and the periodic table|Element Kingdom|⚗️|c|cosmos|cubes atom|H He Li|periodic element elements group period valency
Atoms and molecules|Atomic Universe|⚛️|c|cosmos|atom crystal|⚛️ O₂ H₂O|atom atoms molecule molecules proton neutron electron isotope
Chemical reactions|Reaction Laboratory|🧪|c|lab|flask chimney|🧪 🔥 ⇌|reaction reactions reactant catalyst oxidation reduction combustion
Acids and bases|Chemical Factory|⚗️|c|lab|flask chimney|pH 🍋 🧼|acid acids base bases alkali ph salt neutralisation indicator litmus
Metals and non-metals|Mining City|⛏️|c|heritage|crystal gear|Fe Cu Au|metal metals ore alloy corrosion metallurgy malleable
Organic chemistry|Molecular City|🧪|c|cosmos|atom flask|C H ⬡|organic hydrocarbon carbon alkane alkene polymer alcohol
States of matter|Matter Dimension|🌡️|c|snow|crystal flask|🧊 💧 ♨️|solid liquid gas evaporation melting boiling condensation sublimation
science|Physics
Force and motion|Motion Racing World|🏎️|c|field|flags arch|F a 🏎️|force motion velocity acceleration newton friction momentum inertia speed
Gravity|Gravity Island|🌌|w|cosmos|planet crystal|g 🍎 🪐|gravity gravitational weight orbit fall
Light|Light Dimension|💡|c|pastel|bulb lens|💡 🌈 ☀️|light reflection refraction spectrum shadow mirror
Sound|Sound Wave City|🔊|c|cyber|bars drum|🔊 〰️ Hz|sound wave waves frequency amplitude echo pitch vibration
Electricity|Electric City|⚡|c|cyber|coil bulb|⚡ V Ω|electricity current voltage resistance circuit circuits ohm resistor
Magnetism|Magnetic World|🧲|c|cyber|magnet coil|N S 🧲|magnet magnets magnetic magnetism pole compass electromagnet
Energy|Energy Power Plant|🔋|c|ember|coil windmill|🔋 ⚡ J|energy kinetic potential power turbine generator joule
Optics|Optical Laboratory|🔭|c|lab|lens arch|🔭 👓 🔍|optics lens lenses telescope microscope focal concave convex prism
Thermodynamics|Thermal Energy Station|🌡️|c|ember|chimney gear|🌡️ 🔥 ❄️|heat thermodynamics entropy temperature conduction convection carnot
maths|Mathematics
Numbers|Number Kingdom|👑|c|pastel|cubes castle|1 2 3|numbers integer integers prime natural whole counting
Addition and subtraction|Calculation Village|➕|w|field|cubes tent|+ − =|addition subtraction add subtract sum difference carry
Multiplication and division|Arithmetic Factory|✖️|c|heritage|gear cubes|× ÷ =|multiplication division multiply divide product quotient remainder tables
Fractions|Fraction Island|🍕|w|aqua|coin cubes|½ ¼ ¾|fraction fractions numerator denominator
Decimals|Decimal City|🏙️|c|pastel|cubes tower|0.1 0.5 .|decimal decimals tenths hundredths
Percentage|Discount Marketplace|🛒|c|heritage|coin flags|% 50% 🏷️|percentage percent discount profit loss interest
Algebra|Algebra Castle|🏰|w|heritage|castle cubes|x y =|algebra variable equation equations expression polynomial quadratic linear
Geometry|Geometry World|📐|c|pastel|triangle cubes|△ ○ □|geometry angle angles triangle parallel congruent circle theorem
Shapes|Shape Dimension|🔷|c|pastel|cubes triangle|● ■ ▲|shape shapes square rectangle polygon cube sphere cone
Mensuration|Measurement City|📏|c|lab|tower cubes|cm² m³ 📏|mensuration area volume perimeter surface cylinder
Statistics|Data Analysis Centre|📊|c|cyber|bars dome|📊 x̄ Σ|statistics mean median mode deviation histogram frequency average
Probability|Probability Carnival|🎲|c|stage|cubes tent|🎲 ½ 🃏|probability chance random outcome event sample dice likely
Trigonometry|Triangle Tower|📡|c|heritage|triangle tower|sin cos tan|trigonometry sine cosine tangent hypotenuse sin cos tan
Calculus|Infinite Dimension|♾️|c|cosmos|stairs crystal|∫ dx ∞|calculus derivative integral limit differentiation integration
Coordinate geometry|Graphing City|📈|c|cyber|bars triangle|x y (0,0)|coordinate coordinates axis slope graph plot parabola
Matrices|Matrix Laboratory|🧩|c|cyber|cubes maze|[] ×|matrix matrices determinant row column inverse eigenvalue
Number systems|Binary and Number Realm|🔢|c|cyber|cubes servers|0 1 F|binary octal hexadecimal bits base conversion
history|History
Ancient civilizations|Ancient Kingdom|🏛️|w|heritage|temple stairs|🏛️ 🏺 📜|civilization civilisation mesopotamia ancient tribe settlement
Egyptian civilization|Ancient Egypt|🏺|w|desert|pyramid temple|𓂀 🏺 🐪|egypt egyptian pharaoh pyramid nile mummy hieroglyphs
Indus Valley|Indus Valley City|🏺|w|desert|stairs castle|🏺 🧱 🐂|indus harappa harappan mohenjo daro seals
Greek civilization|Ancient Greece|🏛️|w|heritage|temple mask|Α Ω 🏛️|greek greece athens sparta zeus plato aristotle
Roman Empire|Roman Empire|🏟️|w|heritage|temple arch|SPQR ⚔️ 🏟️|roman rome caesar senate gladiator augustus
Medieval period|Medieval Kingdom|🏰|w|storm|castle flags|🏰 🛡️ 👑|medieval feudal knight knights castle crusades lord bastille robespierre monarchy tsar
Indian kingdoms|Royal Kingdoms|👑|w|heritage|gopuram castle|👑 🐘 🪷|maurya gupta chola mughal vijayanagara ashoka akbar kingdom dynasty
Freedom struggle|Independence Era|🇮🇳|w|heritage|flags clocktower|🇮🇳 ✊ 📜|gandhi independence freedom satyagraha nehru colonial swadeshi british
World wars|Historical War Zone|⚔️|c|smog|flags clocktower|🕊️ 📰 🗺️|war hitler allies axis treaty versailles nazi trench
Industrial Revolution|Industrial Revolution City|🏭|c|smog|chimney gear|⚙️ 🚂 🏭|industrial steam textile factory railway watt
geo|Geography
Continents|World Explorer|🌍|w|natural|globe flags|🌍 🌏 🌎|continent continents asia africa europe antarctica
Oceans|Ocean Kingdom|🌊|w|aqua|lighthouse crystal|🌊 🐋 🐠|ocean oceans tides currents pacific atlantic marine coral
Mountains|Mountain Expedition|🏔️|w|snow|tent flags|🏔️ 🧗 ⛰️|mountain mountains himalaya peak fold plateau glacier
Deserts|Desert Adventure|🏜️|w|desert|tent pyramid|🏜️ 🐪 🌵|desert deserts sahara dune dunes arid cactus thar
Volcanoes|Volcanic Island|🌋|w|ember|volcano crystal|🌋 🔥 🪨|volcano volcanoes lava magma eruption crater tectonic
Rivers|River Valley|🏞️|w|natural|lighthouse tree|🏞️ 💧 🛶|river rivers delta tributary meander floodplain basin
Climate|Climate Research Centre|🌦️|w|snow|globe windmill|🌡️ 🧊 🌍|climate monsoon tropical polar greenhouse warming
Maps and directions|Navigation World|🧭|w|heritage|globe tower|N E 🧭|map maps compass latitude longitude scale direction
civic|Civics
Constitution|Constitution Hall|📜|c|heritage|temple book|📜 ⚖️ §|constitution preamble amendment fundamental rights duties
Democracy|Democracy City|🗳️|c|pastel|dome flags|🗳️ 👥 🕊️|democracy citizens equality liberty representative
Government|Government Headquarters|🏢|c|lab|dome flags|🏢 🏛️ ✍️|government executive minister president federal state governor
Parliament|Parliament House|🏛️|c|heritage|dome clocktower|🏛️ 🎙️ 📜|parliament lok rajya sabha bill legislature speaker
Judiciary|Justice City|⚖️|c|heritage|scales temple|⚖️ 🔨 📚|judiciary court courts judge justice supreme appeal
Elections|Election Arena|🗳️|c|stage|flags arch|🗳️ ✅ 📢|election elections vote voter ballot candidate constituency
civic|Economics
Money and banking|Financial City|🏦|c|lab|coin temple|💰 🏦 ₹|money bank banks banking loan credit currency deposit
Trade and commerce|Global Marketplace|🛒|c|heritage|globe coin|📦 🚢 🛒|trade commerce export import tariff goods merchant
Supply and demand|Business District|📈|c|lab|bars coin|📈 📉 ⚖️|supply demand equilibrium price elasticity market
Industries|Industrial Zone|🏭|c|smog|gear chimney|🏭 ⚙️ 👷|industry industries manufacturing raw labour production
Resources|Resource Management World|🌎|w|field|globe windmill|🌎 🪵 💧|allocation scarcity factors land labour capital
Globalization|Global Trade Hub|🚢|c|aqua|globe flags|🌐 ✈️ 🚢|globalization globalisation multinational outsourcing wto
story|English
Grammar|Grammar Kingdom|👑|c|pastel|castle book|a an the|grammar sentence clause phrase subject predicate article punctuation
Vocabulary|Word City|🏙️|c|pastel|book cubes|A Z 📖|vocabulary synonym synonyms antonym antonyms meaning word words idiom
Tenses|Time Grammar Tower|⏰|c|storm|clocktower hourglass|was is will|tense tenses past present future perfect continuous
Comprehension|Mystery Reading Mansion|📖|c|storm|book lens|? 🔍 📖|comprehension passage inference paragraph reading
Literature|Storybook World|📚|c|stage|book castle|📚 ✒️ 🎭|literature novel character plot author shakespeare fiction
Poetry|Poetry Garden|🌸|w|garden|book tree|🌸 ✒️ 🌙|poem poetry poet rhyme stanza metaphor simile verse
Writing skills|Writer's Studio|✍️|c|pastel|book easel|✍️ ✉️ 📝|essay letter writing paragraph draft report diary
Communication|Communication City|🎤|c|stage|arch bars|🎤 💬 👂|communication listening speaking conversation message
Spelling|Spelling Arena|🔤|c|stage|cubes trophy|A B C|spelling spell letters vowel consonant silent
Parts of speech|Grammar Castle|🏰|w|pastel|castle cubes|noun verb adj|noun verb adjective adverb pronoun preposition conjunction speech
story|Languages
Tamil literature|Tamil Heritage Kingdom|🏛️|w|heritage|gopuram book|அ ஆ இ|tamil thirukkural silappathikaram literature
Tamil grammar|Ilakkanam City|🏰|c|heritage|gopuram cubes|க ங ச|ilakkanam tamil grammar tholkappiyam
Ancient Tamil history|Sangam Era|🏺|w|desert|gopuram temple|சங் 🏺 🐘|sangam chera chola pandya tamil keeladi
Tamil poetry and stories|Tamil Story World|📖|w|garden|book gopuram|கதை 📖 🪔|bharathiyar kavithai tamil story kathai
Hindi grammar|Hindi Grammar Nagar|🏰|c|heritage|castle cubes|अ आ इ|hindi vyakaran sangya sarvanam kriya
Hindi vocabulary|Shabd Kingdom|👑|c|pastel|book castle|क ख ग|hindi shabd vocabulary paryayvachi vilom
Hindi literature|Hindi Storyverse|📚|c|stage|book mask|कथा 📚 ✒️|premchand hindi kabir sahitya kahani
Other languages|Language Explorer|🌍|c|pastel|globe book|Bonjour Hola こ|french spanish german japanese sanskrit language translation
cyber|Computer Science
Computer fundamentals|Computer City|🖥️|c|cyber|servers cubes|🖥️ ⌨️ 🖱️|computer computers input output keyboard memory cpu storage
Hardware|Machine Factory|⚙️|c|cyber|gear servers|⚙️ 💾 🔌|hardware motherboard processor ram disk gpu port
Software|Software Development Hub|💻|c|cyber|servers bars|💻 📦 ✅|software agile testing requirements sdlc waterfall version
Operating systems|OS Control Centre|🖥️|c|cyber|servers gear|⏻ 🖥️ ⏱️|operating process processes scheduling deadlock paging thread kernel semaphore
Programming|Coding Kingdom|💻|c|cyber|castle servers|{} ;|programming code loop loops function functions variable compiler
Python|Python Jungle|🐍|w|garden|tree cubes|🐍 def :|python def print list tuple dictionary pandas numpy
Java|Java Tech City|☕|c|ember|servers tower|☕ {} ;|java class object inheritance polymorphism jvm interface
C programming|C Programming Factory|⚙️|c|smog|gear servers|C * &|pointer pointers printf scanf struct malloc
Data structures|Data Structure Dungeon|🗃️|c|storm|maze cubes|[] → 🌲|stack queue linked tree array node traversal heap
Algorithms|Algorithm Puzzle World|🧩|c|cyber|maze stairs|O(n) 🧩 →|algorithm algorithms sorting searching complexity greedy recursion dynamic
Database management|Database Vault|🗄️|c|cyber|servers castle|🗄️ 🔑 SQL|database databases sql table tables key normalisation normalization transaction dbms
Networking|Network City|🌐|c|cyber|globe servers|🌐 📡 IP|network networks router switch tcp ip osi protocol packet topology
Internet|Digital World|🌍|c|cyber|globe bars|www @ 🌐|internet website browser email url web isp
Cybersecurity|Cyber Fortress|🔐|c|storm|castle servers|🔐 🛡️ 🔑|security cybersecurity malware phishing encryption firewall hacker password
Artificial intelligence|AI Research City|🤖|c|cyber|robot brain|🤖 🧠 💡|ai artificial intelligence agent expert reasoning chatbot
Machine learning|Machine Learning Laboratory|🧠|c|lab|brain bars|🧠 📊 🤖|learning supervised unsupervised neural training regression classification clustering dataset
Robotics|Robotics Factory|🤖|c|smog|robot gear|🤖 🦾 ⚙️|robot robots robotics sensor actuator arm servo
Cloud computing|Cloud Kingdom|☁️|c|pastel|castle servers|☁️ 🖥️ ⬆️|cloud aws azure virtualization saas iaas server
Web development|Web Developer City|🌐|c|cyber|bars servers|</> # {}|html css javascript web frontend backend react
Blockchain|Blockchain Universe|⛓️|c|cosmos|cubes crystal|⛓️ # 🔗|blockchain bitcoin ledger hash mining decentralized
Data science|Data Analytics Centre|📊|c|cyber|bars dome|📊 🔍 📈|data analytics visualization cleaning dataset science
art|Art and Design
Basic drawing|Sketching Village|✏️|w|pastel|easel tent|✏️ 🎨 📄|drawing sketch sketching shading line pencil
Colour theory|Colour Kingdom|🌈|c|pastel|easel castle|🔴 🟡 🔵|colour color hue primary secondary complementary
Watercolour|Watercolour Garden|🎨|w|garden|easel tree|💧 🎨 🖌️|watercolour watercolor wash brush pigment
Oil painting|Artist's Studio|🎨|c|heritage|easel dome|🖼️ 🎨 🖌️|oil painting canvas varnish impressionism
Sculpture|Sculpture Island|🗿|w|heritage|mask stairs|🗿 🔨 🏺|sculpture clay carving statue bronze
Paper craft|Craft Workshop|📄|c|pastel|cubes easel|📄 ✂️ 🦢|paper origami craft folding quilling
Graphic design|Digital Design City|🎨|c|cyber|easel bars|🎨 Aa ▣|graphic design typography logo layout poster
Photography|Photography World|📸|w|natural|lens easel|📸 🔆 f/|photography camera aperture shutter exposure composition iso
Animation|Animation Studio|🎬|c|stage|arch lens|🎬 ▶ 🎞️|animation keyframe keyframes frames rigging storyboard
Architecture|Architect's City|🏛️|c|lab|tower dome|🏛️ 📐 🧱|architecture building blueprint column facade design
music|Music and Performing Arts
Musical notes|Music Kingdom|🎼|c|stage|note castle|♪ ♫ 🎼|note notes scale octave staff clef melody swara
Rhythm|Rhythm Island|🥁|w|stage|drum note|🥁 ♩ 4/4|rhythm beat tempo tala meter
Instruments|Instrument Museum|🎸|c|heritage|drum note|🎸 🎹 🎻|instrument instruments guitar piano violin flute veena
Classical music|Classical Music Palace|🎻|c|heritage|dome note|🎻 🎼 ♪|raga carnatic hindustani symphony mozart beethoven classical
Singing|Singing Arena|🎤|c|stage|arch note|🎤 ♪ 🎶|singing vocal voice pitch breath choir
Classical dance|Cultural Dance Kingdom|💃|c|heritage|gopuram mask|💃 🪔 🎭|bharatanatyam kathak mudra odissi kuchipudi
Modern dance|Dance City|🕺|c|cyber|arch bars|🕺 🎧 ✨|dance hiphop choreography contemporary
Theatre|Theatre World|🎭|c|stage|mask arch|🎭 🎬 💡|theatre theater acting stage actor rehearsal
Drama|Drama Studio|🎬|c|stage|mask book|🎬 🎭 📜|drama scene dialogue monologue script tragedy comedy
sport|Sports and Health
Athletics|Olympic Stadium|🏃|c|field|arch trophy|🏃 🥇 🏅|athletics sprint relay marathon javelin olympic hurdles
Football|Football Arena|⚽|c|field|goal trophy|⚽ 🥅 🏆|football soccer goalkeeper offside penalty dribbling
Cricket|Cricket Stadium|🏏|c|field|trophy flags|🏏 🏆 6|cricket wicket batsman bowler innings over
Basketball|Basketball Court|🏀|c|field|goal trophy|🏀 🏆 3|basketball rebound dunk hoop
Volleyball|Volleyball Arena|🏐|c|field|goal flags|🏐 🏆 ✋|volleyball spike serve libero
Badminton|Sports Complex|🏸|c|field|goal trophy|🏸 🏆 21|badminton shuttlecock racket smash
Swimming|Aquatic World|🏊|w|aqua|lighthouse flags|🏊 🌊 🥽|swimming freestyle backstroke butterfly stroke
Yoga|Peaceful Mountain Retreat|🧘|w|garden|temple crystal|🧘 🕉️ 🌄|yoga asana pranayama meditation surya
Fitness|Fitness Training Centre|🏋️|c|field|trophy arch|🏋️ 💪 ⏱️|fitness strength endurance workout flexibility warm
Martial arts|Martial Arts Dojo|🥋|w|heritage|arch drum|🥋 👊 ☯|karate judo taekwondo martial kalaripayattu
Nutrition|Nutrition Laboratory|🥗|c|garden|flask scales|🥗 🍎 💊|nutrition vitamin vitamins protein carbohydrate balanced diet
Human fitness|Sports Science Centre|🧬|c|lab|brain trophy|🫀 📈 🏃|physiology biomechanics heart rate stamina injury
mind|Life Skills
Values and ethics|Wisdom Kingdom|🏫|w|garden|temple scales|🤝 💛 ⚖️|ethics moral values honesty kindness respect
Human behaviour|Mind Palace|🧠|c|cosmos|brain maze|🧠 💭 ❤️|psychology behaviour behavior emotion freud perception personality
Saving and budgeting|Money Management City|💰|c|lab|coin bars|💰 🐷 📒|saving budget budgeting expenses income invest
Starting a business|Startup City|🚀|c|lab|tower bulb|🚀 💡 📈|startup entrepreneur entrepreneurship pitch investor customer
Public speaking|Speaker's Arena|🎤|c|stage|arch flags|🎤 👏 💬|speech audience speaking debate confidence
Teamwork and leadership|Leadership Kingdom|🤝|w|field|flags castle|🤝 ⭐ 🚩|leadership teamwork team leader delegation motivation
First aid|Medical Rescue Centre|🏥|c|lab|cross tent|➕ 🩹 🚑|cpr bandage emergency wound burn fracture aid
Road safety|Smart Traffic City|🚦|c|natural|flags arch|🚦 🚸 🛑|traffic road signal pedestrian helmet zebra
General knowledge|Knowledge Universe|🌍|c|natural|globe book|? 🌍 💡|capital quiz knowledge facts
Food science|Food Laboratory|🍎|c|pastel|flask scales|🍎 🧪 🍞|food preservation fermentation additives cooking pasteurisation
space|Space
Solar system|Galactic Frontier|🚀|w|cosmos|planet lens|🚀 🪐 ☀️|planet planets solar mars jupiter saturn rocket satellite moon
Stars and galaxies|Galaxy Explorer|🔭|w|cosmos|planet crystal|⭐ 🔭 🌌|star stars galaxy galaxies nebula supernova astronomy universe
"""


VAGUE = {"revolution", "empire", "civilization", "period", "kingdoms", "world"}      # in the name of many topics: they do not point to one of them


def _read():
    out, region, subject = collections.OrderedDict(), "", ""
    for line in TABLE.strip().split("\n"):
        p = line.split("|")
        if len(p) == 2:
            region, subject = p
            continue
        topic, name, icon, world, style, marks, signs, words = p
        tid = re.sub(r"[^a-z0-9]+", "-", topic.lower()).strip("-")
        out[tid] = {"id": tid, "region": REGIONS[region], "subject": subject, "topic": topic, "name": name, "icon": icon, "world": "wildlife" if world == "w" else "city", "style": style, "marks": marks.split(), "signs": signs.split(), "words": set(words.split()) | {w for w in re.findall(r"[a-z]+", topic.lower()) if len(w) > 3} - VAGUE}
    return out


THEMES = _read()
_rare = collections.Counter(w for t in THEMES.values() for w in t["words"])


def listing():
    """All themes for the AI, short enough for a free model."""
    by = collections.OrderedDict()
    for t in THEMES.values():
        by.setdefault(t["subject"], []).append(t["id"])
    return "\n".join(f"{s}: {', '.join(v)}" for s, v in by.items())


_stem = lambda w: w[:-1] if len(w) > 3 and w.endswith("s") else w
_SMALL = {"and", "of", "the", "a", "an", "in", "to", "on", "for", "with", "class", "chapter", "unit", "basics", "introduction", "intro", "about", "teach", "me", "learn", "notes", "lesson", "science"}
_plain = lambda t: {_stem(w) for w in re.findall(r"[a-z0-9]+", t.lower())} - _SMALL


def by_name(text):
    """A few words, such as "C programming" or a heading: the theme whose own name stands in them. The most exact name wins."""
    said = _plain(text)
    if not said or len(text.split()) > 9:
        return None
    hits = []
    for k, t in THEMES.items():
        own = _plain(t["topic"])
        if own and own <= said:
            hits.append((len(own), t["subject"].lower().split()[0] in text.lower(), -min(text.lower().find(w) for w in own), k))
        elif len(said & (own | _plain(t["subject"]))) == len(said) and said & own:            # "Tamil poetry" for "Tamil poetry and stories"
            hits.append((len(said & own) - 0.5, True, 0, k))
    return max(hits)[3] if hits else None


def by_words(text):
    """The theme whose words appear most, found without AI. None when nothing really fits."""
    if len(text.split()) <= 9 and by_name(text):
        return by_name(text)
    n = collections.Counter(re.findall(r"[a-z]+", text.lower()))
    score = {k: sum(min(n[w], 4) / _rare[w] for w in t["words"]) for k, t in THEMES.items()}
    best = max(score, key=score.get)
    return best if score[best] >= 1 else by_name(text.strip().split("\n")[0])


def view(tid):
    t = THEMES.get(tid)
    return {k: v for k, v in t.items() if k != "words"} if t else None

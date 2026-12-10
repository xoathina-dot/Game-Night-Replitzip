// ================================================================
//  GAME NIGHT · Fragen und Runden
//  Hier kannst du alles ändern. Nach dem Speichern in der Moderation
//  unter "Werkzeuge" auf "Fragen neu laden" tippen oder den Server neu starten.
//
//  Rundentypen:
//   text       – Teams tippen eine Antwort ins Handy, du hakst auf deinem Tablet ab (a = Lösung,
//                accept = weitere Schreibweisen, nur für die Vorschläge)
//   confidence – Kategorie mit 4 Fragen, jedes Team verteilt die Punkte 1 bis 4 (jede nur einmal)
//   ab         – zwei Möglichkeiten A/B, correct = "A" oder "B"
//   buzz       – Buzzer-Runde, du wertest mit Richtig/Falsch (audio, img optional)
//                buzzCycle: true = jedes Team buzzert einmal, bis alle dran waren
//                from / to = Audio nur von Sekunde X bis Y abspielen
//   mashup     – Teams schreiben die Songs auf, du vergibst je 1 Punkt für Titel und Interpret
//   order  – sechs Dinge in die richtige Reihenfolge bringen (list in RICHTIGER Reihenfolge eintragen)
//   clues  – Who dis?: fünf Hinweise von schwer nach leicht, früher richtig = mehr Punkte
//   tf     – Wahr oder falsch (a: true = Αλήθεια, false = Ψέμα)
//
//  points = Punkte pro richtiger Antwort (Standard 1)
// ================================================================

module.exports = {
  title: 'Game Night',
  subtitle: 'Χριστουγεννιάτικη Έκδοση',

  rounds: [
    // ------------------------------------------------------------
    {
      type: 'text', title: 'Πέντε που καίνε', points: 2,
      rules: 'Πέντε ερωτήσεις. Γράψτε την απάντηση στο κινητό. 2 πόντοι για κάθε σωστή απάντηση.',
      items: [
        { q: 'Ποια είναι η πρωτεύουσα της Αυστραλίας;', a: 'Καμπέρα', accept: ['Canberra'] },
        { q: 'Ποιος ζωγράφισε την «Έναστρη νύχτα»;', a: 'Βίνσεντ βαν Γκογκ', accept: ['Van Gogh', 'Βαν Γκογκ', 'Vincent van Gogh'] },
        { q: 'Ποιο είναι το μεγαλύτερο όργανο του ανθρώπινου σώματος;', a: 'Το δέρμα', accept: ['δέρμα', 'Haut', 'skin'] },
        { q: 'Ποιος είναι ο μακρύτερος ποταμός της Ευρώπης;', a: 'Ο Βόλγας', accept: ['Βόλγας', 'Volga', 'Wolga'] },
        { q: 'Σε ποια χώρα ξεκίνησε η παράδοση του στολισμένου χριστουγεννιάτικου δέντρου;', a: 'Γερμανία', accept: ['Deutschland', 'Germany'] }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'buzz', title: 'Πού στον κόσμο;', points: 1, buzzCycle: true,
      prompt: 'Σε ποια χώρα βρισκόμαστε;',
      rules: 'Όποιος ξέρει, πατάει τον buzzer. Κάθε ομάδα παίζει μία φορά, μέχρι να παίξουν όλες. Μετά ξεκινάμε πάλι.',
      // Fotos in public/media/orte/ ablegen (01.jpg bis 12.jpg). Fehlt ein Foto, zeigt die Bühne einen Platzhalter.
      items: [
        { img: 'orte/01.jpg', a: 'Ιταλία', accept: ['Italien', 'Italy'], info: 'Ακτή Αμάλφι' },
        { img: 'orte/02.jpg', a: 'Ισλανδία', accept: ['Island', 'Iceland'], info: 'Βόρειο σέλας' },
        { img: 'orte/03.jpg', a: 'Ινδία', accept: ['Indien', 'India'], info: 'Ταζ Μαχάλ' },
        { img: 'orte/04.jpg', a: 'Ιορδανία', accept: ['Jordanien', 'Jordan'], info: 'Πέτρα' },
        { img: 'orte/05.jpg', a: 'Ιρλανδία', accept: ['Irland', 'Ireland'], info: 'Cliffs of Moher' },
        { img: 'orte/06.jpg', a: 'Κροατία', accept: ['Kroatien', 'Croatia'], info: 'Ντουμπρόβνικ' },
        { img: 'orte/07.jpg', a: 'Κούβα', accept: ['Kuba', 'Cuba'], info: 'Αβάνα' },
        { img: 'orte/08.jpg', a: 'Τουρκία', accept: ['Türkei', 'Turkey', 'Turkiye'], info: 'Καππαδοκία' },
        { img: 'orte/09.jpg', a: 'Αυστρία', accept: ['Österreich', 'Austria'], info: 'Hallstatt' },
        { img: 'orte/10.jpg', a: 'Τανζανία', accept: ['Tansania', 'Tanzania'], info: 'Κιλιμάντζαρο' },
        { img: 'orte/11.jpg', a: 'Χιλή', accept: ['Chile'], info: 'Παταγονία, Torres del Paine' },
        { img: 'orte/12.jpg', a: 'Φινλανδία', accept: ['Finnland', 'Finland'], info: 'Λαπωνία' }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'confidence', title: 'Κουιζερόλας',
      pick: true, // die Letzten wählen die nächste Kategorie
      rules: 'Τέσσερις ερωτήσεις ανά κατηγορία. Μοιράστε τους πόντους 1, 2, 3 και 4, τον καθένα μία φορά. Τα 4 στην απάντηση που είστε πιο σίγουροι! Την επόμενη κατηγορία τη διαλέγει η ομάδα που είναι τελευταία.',
      values: [1, 2, 3, 4],
      items: [
        { name: 'Μόδα & Design', items: [
          { q: 'Ποιος οίκος μόδας έχει ως λογότυπο δύο αντικριστά «C»;', a: 'Chanel' },
          { q: 'Ποια πολυτελής μάρκα ρολογιών έχει ως σήμα ένα στέμμα;', a: 'Rolex' },
          { q: 'Πώς λέγεται το σχέδιο υφάσματος που μοιάζει με «πόδι κότας»;', a: 'Pied-de-poule' },
          { q: 'Τι χρώμα έχουν οι σόλες στα διάσημα γοβάκια του Louboutin;', a: 'Κόκκινο' }
        ] },
        { name: 'Φαγητό & Ποτό', items: [
          { q: 'Ποιο τυρί βάζουμε στην πίτσα Μαργαρίτα;', a: 'Μοτσαρέλα' },
          { q: 'Από ποιο φυτό φτιάχνεται η τεκίλα;', a: 'Από την αγαύη' },
          { q: 'Ποιο γλυκό σημαίνει στα γαλλικά «καμένη κρέμα»;', a: 'Crème brûlée' },
          { q: 'Πώς λέγεται το ζεστό κρασί με κανέλα, γαρίφαλο και πορτοκάλι στις γερμανικές χριστουγεννιάτικες αγορές;', a: 'Glühwein' }
        ] },
        { name: 'Ιστορία', items: [
          { q: 'Ποια χρονιά έπεσε το Τείχος του Βερολίνου;', a: '1989' },
          { q: 'Ποιος ήταν ο πρώτος άνθρωπος που περπάτησε στη Σελήνη;', a: 'Νιλ Άρμστρονγκ' },
          { q: 'Ποια μάχη έδωσε το όνομά της στον αγώνα των 42 χιλιομέτρων;', a: 'Η Μάχη του Μαραθώνα (490 π.Χ.)' },
          { q: 'Ποιος στέφθηκε αυτοκράτορας τα Χριστούγεννα του 800 μ.Χ.;', a: 'Ο Καρλομάγνος' }
        ] },
        { name: 'Επιστήμη & Τεχνολογία', items: [
          { q: 'Ποιος πλανήτης είναι ο πιο κοντινός στον Ήλιο;', a: 'Ο Ερμής' },
          { q: 'Ποιο είναι το χημικό σύμβολο του νατρίου;', a: 'Na' },
          { q: 'Πόσα οστά έχει το σώμα ενός ενήλικα;', a: '206' },
          { q: 'Ποιος επινόησε το World Wide Web;', a: 'Ο Τιμ Μπέρνερς-Λι' }
        ] },
        { name: 'Pop Culture', items: [
          { q: 'Ποιος σκηνοθέτησε τον «Τιτανικό»;', a: 'Ο Τζέιμς Κάμερον' },
          { q: 'Ποιος μάγος σταματά τον Μπαλρόγκ στη γέφυρα του Καζάντουμ στον «Άρχοντα των Δαχτυλιδιών»;', a: 'Ο Γκάνταλφ' },
          { q: 'Ποιο συγκρότημα έγραψε το «Bohemian Rhapsody»;', a: 'Οι Queen' },
          { q: 'Ποιος πράσινος χαρακτήρας του Δρ. Σουζ προσπαθεί να κλέψει τα Χριστούγεννα;', a: 'Ο Γκρίντς' }
        ] }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'ab', title: 'Η Κότα ή το Αυγό;', points: 2,
      prompt: 'Τι προηγήθηκε;',
      rules: 'Δύο γεγονότα. Ποιο έγινε πρώτο; Πατήστε Α ή Β. 2 πόντοι για κάθε σωστή απάντηση.',
      items: [
        { A: 'iPhone', Ainfo: '2007', B: 'YouTube', Binfo: '2005', correct: 'B' },
        { A: 'Η Μόνα Λίζα', Ainfo: 'γύρω στο 1503', B: 'Ο Κολόμβος φτάνει στην Αμερική', Binfo: '1492', correct: 'B' },
        { A: 'Γέννηση Μότσαρτ', Ainfo: '1756', B: 'Γαλλική Επανάσταση', Binfo: '1789', correct: 'A' },
        { A: 'Coca-Cola', Ainfo: '1886', B: 'Ford Model T', Binfo: '1908', correct: 'A' },
        { A: 'Ελληνική Επανάσταση', Ainfo: '1821', B: 'Αμερικανική Ανεξαρτησία', Binfo: '1776', correct: 'B' },
        { A: 'Πύργος του Άιφελ', Ainfo: '1889', B: 'Άγαλμα της Ελευθερίας', Binfo: '1886', correct: 'B' },
        { A: 'Google', Ainfo: '1998', B: 'Netflix', Binfo: '1997', correct: 'B' },
        { A: 'Βύθιση του Τιτανικού', Ainfo: '1912', B: 'Α\' Παγκόσμιος Πόλεμος', Binfo: '1914', correct: 'A' },
        { A: 'Barbie', Ainfo: '1959', B: 'Star Wars', Binfo: '1977', correct: 'A' },
        { A: 'Πρώτη χριστουγεννιάτικη κάρτα', Ainfo: '1843', B: 'Πρώτο γραμματόσημο', Binfo: '1840', correct: 'B' },
        { A: 'Πρώτο Μουντιάλ', Ainfo: '1930', B: 'Πρώτοι σύγχρονοι Ολυμπιακοί Αγώνες', Binfo: '1896', correct: 'B' },
        { A: 'Instagram', Ainfo: '2010', B: 'Twitter', Binfo: '2006', correct: 'B' },
        { A: 'LEGO', Ainfo: '1932', B: 'Monopoly', Binfo: '1935', correct: 'A' },
        { A: 'Γέννηση Μπετόβεν', Ainfo: '1770', B: 'Γέννηση Ναπολέοντα', Binfo: '1769', correct: 'B' },
        { A: 'Wikipedia', Ainfo: '2001', B: 'Facebook', Binfo: '2004', correct: 'A' }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'buzz', title: 'Sing it back to me', words: true,
      rules: 'Η μουσική σταματά κάπου στη μέση. Όποιος πατήσει πρώτος τον buzzer, συνεχίζει το τραγούδι: γράψτε τους στίχους στο κινητό ή τραγουδήστε! Ένας πόντος για κάθε σωστή λέξη, μέχρι το πρώτο λάθος.',
      // words: true = 1 Punkt pro richtigem Wort bis zum ersten Fehler. Die Moderation zählt mit (oder übernimmt die getippten Wörter).
      // q = was auf der Bühne steht, a = Titel/Interpret, lyrics = der Text ab der Stelle, an der die Musik stoppt
      // from / to = Ausschnitt in Sekunden: bei "to" stoppt die Musik (0 = ganze Datei)
      items: [
        { q: 'Τραγούδι 1', a: 'Titel und Interpret eintragen', lyrics: 'Liedtext ab dem Stopp eintragen', audio: 'songs/sing-01.mp3', from: 0, to: 0 },
        { q: 'Τραγούδι 2', a: 'Titel und Interpret eintragen', lyrics: 'Liedtext ab dem Stopp eintragen', audio: 'songs/sing-02.mp3', from: 0, to: 0 },
        { q: 'Τραγούδι 3', a: 'Titel und Interpret eintragen', lyrics: 'Liedtext ab dem Stopp eintragen', audio: 'songs/sing-03.mp3', from: 0, to: 0 },
        { q: 'Τραγούδι 4', a: 'Titel und Interpret eintragen', lyrics: 'Liedtext ab dem Stopp eintragen', audio: 'songs/sing-04.mp3', from: 0, to: 0 },
        { q: 'Τραγούδι 5', a: 'Titel und Interpret eintragen', lyrics: 'Liedtext ab dem Stopp eintragen', audio: 'songs/sing-05.mp3', from: 0, to: 0 },
        { q: 'Τραγούδι 6', a: 'Titel und Interpret eintragen', lyrics: 'Liedtext ab dem Stopp eintragen', audio: 'songs/sing-06.mp3', from: 0, to: 0 }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'order', title: 'Βάλ\' τα στη σειρά!', scoring: 'tiers', tiers: [[6, 3], [4, 1]],
      // tiers: [[6, 3], [4, 1]] = alles richtig 3 Punkte, mindestens 4 richtige Positionen 1 Punkt
      // andere Möglichkeiten: scoring: 'position' (1 Punkt pro Position) oder 'all' (points nur wenn alles stimmt)
      rules: 'Βάλτε τα έξι στη σωστή σειρά. Όλα σωστά: 3 πόντοι. Τουλάχιστον 4 στη σωστή θέση: 1 πόντος.',
      items: [
        { q: 'Ποτάμια, από το μακρύτερο στο μικρότερο', list: [['Νείλος', '~6.650 χλμ'], ['Γιανγκτσέ', '~6.300 χλμ'], ['Μισισιπής', '~3.730 χλμ'], ['Βόλγας', '~3.530 χλμ'], ['Δούναβης', '~2.850 χλμ'], ['Ρήνος', '~1.230 χλμ']] },
        { q: 'Ταινίες, από την παλαιότερη στη νεότερη', list: [['Pulp Fiction', '1994'], ['Τιτανικός', '1997'], ['Ο Άρχοντας των Δαχτυλιδιών', '2001'], ['Avatar', '2009'], ['Παράσιτα', '2019'], ['Oppenheimer', '2023']] },
        { q: 'Ιστορικά γεγονότα, από το παλαιότερο στο νεότερο', list: [['Μάχη του Μαραθώνα', '490 π.Χ.'], ['Άλωση της Κωνσταντινούπολης', '1453'], ['Ο Κολόμβος φτάνει στην Αμερική', '1492'], ['Γαλλική Επανάσταση', '1789'], ['Ελληνική Επανάσταση', '1821'], ['Ίδρυση του ΟΗΕ', '1945']] },
        { q: 'Πλανήτες, από τον πιο κοντινό στον Ήλιο', list: [['Ερμής', '~58 εκατ. χλμ'], ['Άρης', '~228 εκατ. χλμ'], ['Δίας', '~778 εκατ. χλμ'], ['Κρόνος', '~1.434 εκατ. χλμ'], ['Ουρανός', '~2.871 εκατ. χλμ'], ['Ποσειδώνας', '~4.495 εκατ. χλμ']] },
        { q: 'Χώρες της Ευρώπης, από τον μεγαλύτερο πληθυσμό', list: [['Γερμανία', '~84 εκατ.'], ['Γαλλία', '~68 εκατ.'], ['Ιταλία', '~59 εκατ.'], ['Ισπανία', '~48 εκατ.'], ['Πολωνία', '~37 εκατ.'], ['Ελλάδα', '~10,4 εκατ.']] },
        { q: 'Άλμπουμ, από το παλαιότερο στο νεότερο', list: [['Abbey Road', '1969'], ['The Dark Side of the Moon', '1973'], ['Thriller', '1982'], ['Nevermind', '1991'], ['Back to Black', '2006'], ['Lemonade', '2016']] },
        { q: 'Εφαρμογές, από την παλαιότερη στη νεότερη', list: [['Facebook', '2004'], ['YouTube', '2005'], ['Twitter', '2006'], ['Spotify', '2008'], ['WhatsApp', '2009'], ['Instagram', '2010']] },
        { q: 'Χριστουγεννιάτικα τραγούδια, από το παλαιότερο στο νεότερο', list: [['Jingle Bells', '1857'], ['White Christmas', '1942'], ['Rockin\' Around the Christmas Tree', '1958'], ['Last Christmas', '1984'], ['Fairytale of New York', '1987'], ['All I Want for Christmas Is You', '1994']] }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'clues', title: 'Who dis?', buzz: true, penalty: 1,
      // buzz: true = Buzzer-Runde: wer zuerst buzzert und richtig liegt, bekommt die Punkte des aktuellen Hinweises
      // penalty: 1 = falsch gebuzzert kostet 1 Punkt
      clueScale: [5, 4, 3, 2, 1], // Punkte, je nachdem bei welchem Hinweis getippt wurde
      rules: 'Πέντε στοιχεία, από το δύσκολο στο εύκολο. Όποιος ξέρει, πατάει τον buzzer! Πόντοι ανάλογα με το στοιχείο: 5, 4, 3, 2, 1. Λάθος απάντηση: −1 πόντος.',
      // Fotos in public/media/personen/ ablegen (01.jpg bis 12.jpg), sie erscheinen beim Auflösen.
      items: [
        { a: 'Λεονάρντο ντα Βίντσι', accept: ['Leonardo da Vinci', 'Da Vinci', 'Ντα Βίντσι', 'Leonardo'], img: 'personen/01.jpg', clues: [
          'Γεννήθηκε το 1452 κοντά στο Βίντσι της Ιταλίας.',
          'Ήταν ζωγράφος, μηχανικός, ανατόμος και εφευρέτης.',
          'Σχεδίασε ιπτάμενες μηχανές πολύ πριν το αεροπλάνο.',
          'Ζωγράφισε τον «Μυστικό Δείπνο».',
          'Ο πίνακάς του «Μόνα Λίζα» βρίσκεται στο Λούβρο.'] },
        { a: 'Μέγας Αλέξανδρος', accept: ['Αλέξανδρος', 'Alexander der Große', 'Alexander the Great', 'Alexander'], img: 'personen/02.jpg', clues: [
          'Γεννήθηκε το 356 π.Χ. στην Πέλλα.',
          'Δάσκαλός του ήταν ο Αριστοτέλης.',
          'Έγινε βασιλιάς στα 20 μετά τη δολοφονία του πατέρα του, Φιλίππου Β\'.',
          'Νίκησε στην Ισσό και στα Γαυγάμηλα τον Πέρση βασιλιά.',
          'Πέθανε στη Βαβυλώνα το 323 π.Χ. στα 32 χρόνια του.'] },
        { a: 'Μαρί Κιουρί', accept: ['Marie Curie', 'Κιουρί', 'Curie'], img: 'personen/03.jpg', clues: [
          'Γεννήθηκε το 1867 στη Βαρσοβία.',
          'Σπούδασε στο Παρίσι.',
          'Ανακάλυψε το πολώνιο και το ράδιο.',
          'Έλαβε Νόμπελ Φυσικής το 1903 και Χημείας το 1911.',
          'Ήταν η πρώτη γυναίκα που έλαβε Νόμπελ και η μόνη με δύο σε διαφορετικές επιστήμες.'] },
        { a: 'Στιβ Τζομπς', accept: ['Steve Jobs', 'Jobs', 'Τζομπς'], img: 'personen/04.jpg', clues: [
          'Γεννήθηκε το 1955 στο Σαν Φρανσίσκο και υιοθετήθηκε.',
          'Την εταιρεία του την ξεκίνησε σε ένα γκαράζ το 1976.',
          'Αναγκάστηκε να φύγει το 1985 και επέστρεψε το 1997.',
          'Αγόρασε την ταινιοπαραγωγή Pixar.',
          'Παρουσίασε το πρώτο iPhone το 2007 και έζησε μέχρι το 2011.'] },
        { a: 'Μπιγιονσέ', accept: ['Beyonce', 'Beyoncé'], img: 'personen/05.jpg', clues: [
          'Γεννήθηκε το 1981 στο Χιούστον.',
          'Άρχισε την καριέρα της στο γυναικείο συγκρότημα Destiny\'s Child.',
          'Έβγαλε το άλμπουμ «Lemonade» το 2016.',
          'Είναι παντρεμένη με τον ράπερ Jay-Z.',
          'Έχει τα περισσότερα βραβεία Grammy στην ιστορία.'] },
        { a: 'Νίκος Καζαντζάκης', accept: ['Καζαντζάκης', 'Kazantzakis', 'Nikos Kazantzakis'], img: 'personen/06.jpg', clues: [
          'Γεννήθηκε το 1883 στο Ηράκλειο της Κρήτης.',
          'Μετέφρασε την Ιλιάδα και την Οδύσσεια.',
          'Το 1957 έχασε το Νόμπελ Λογοτεχνίας από τον Καμύ για μία ψήφο.',
          'Το μυθιστόρημά του «Ζορμπάς» έγινε ταινία το 1964.',
          'Στον τάφο του στο Ηράκλειο διαβάζεις έναν πολύ γνωστό επιτάφιο στίχο που ξεκινά με «Δεν ελπίζω».'] },
        { a: 'Ουσέιν Μπολτ', accept: ['Usain Bolt', 'Bolt', 'Μπολτ'], img: 'personen/07.jpg', clues: [
          'Γεννήθηκε το 1986 στην Τζαμάικα.',
          'Στο σχολείο ήθελε περισσότερο το κρίκετ από τον στίβο.',
          'Το 2009 έβαλε παγκόσμιο ρεκόρ στα 100 μέτρα με 9,58 δευτερόλεπτα.',
          'Έχει οκτώ χρυσά μετάλλια σε Ολυμπιακούς Αγώνες.',
          'Η πόζα του με το χέρι προς τον ουρανό μοιάζει με κεραυνό.'] },
        { a: 'Μελίνα Μερκούρη', accept: ['Melina Mercouri', 'Μερκούρη', 'Μελίνα'], img: 'personen/08.jpg', clues: [
          'Γεννήθηκε το 1920 στην Αθήνα.',
          'Έγινε παγκόσμια γνωστή με την ταινία «Ποτέ την Κυριακή» το 1960.',
          'Έλαβε το βραβείο γυναικείας ερμηνείας στις Κάννες.',
          'Έγινε υπουργός Πολιτισμού το 1981.',
          'Αγωνίστηκε για την επιστροφή των Γλυπτών του Παρθενώνα.'] },
        { a: 'Ουόλτ Ντίσνεϊ', accept: ['Walt Disney', 'Disney', 'Ντίσνεϊ'], img: 'personen/09.jpg', clues: [
          'Γεννήθηκε το 1901 στο Σικάγο.',
          'Από το σχέδιό του γεννήθηκε ένα ποντίκι το 1928.',
          'Το 1937 βγήκε η πρώτη μεγάλη ταινία σχεδίων του, η «Χιονάτη».',
          'Άνοιξε το πρώτο θεματικό πάρκο του το 1955.',
          'Έχει κερδίσει τα περισσότερα Όσκαρ από οποιονδήποτε άλλο.'] },
        { a: 'Τσαρλς Ντίκενς', accept: ['Charles Dickens', 'Dickens', 'Ντίκενς'], img: 'personen/10.jpg', clues: [
          'Γεννήθηκε το 1812 στο Πόρτσμουθ.',
          'Δούλεψε σε εργοστάσιο στα 12 του χρόνια.',
          'Έγραψε τον «Όλιβερ Τουίστ» και τις «Μεγάλες Προσδοκίες».',
          'Το 1843 έγραψε μια νουβέλα για έναν τσιγκούνη και τρία φαντάσματα την παραμονή των Χριστουγέννων.',
          'Ο ήρωας της νουβέλας λέγεται Εμπενίζερ Σκρούτζ.'] },
        { a: 'Ισαάκ Νεύτων', accept: ['Isaac Newton', 'Newton', 'Νεύτων', 'Νιούτον'], img: 'personen/11.jpg', clues: [
          'Γεννήθηκε τα Χριστούγεννα του 1642, σύμφωνα με το παλιό ημερολόγιο.',
          'Σπούδασε και δίδαξε στο Κέιμπριτζ.',
          'Δημοσίευσε τα «Principia» το 1687.',
          'Διατύπωσε τους τρεις νόμους της κίνησης.',
          'Η ιστορία λέει ότι ένα μήλο τον οδήγησε στη βαρύτητα.'] },
        { a: 'Βόλφγκανγκ Άμαντεους Μότσαρτ', accept: ['Μότσαρτ', 'Mozart', 'Wolfgang Amadeus Mozart'], img: 'personen/12.jpg', clues: [
          'Γεννήθηκε το 1756 στο Σάλτσμπουργκ.',
          'Έπαιζε μουσική σε βασιλικές αίθουσες από τα 5 του.',
          'Σύνθεσε πάνω από 600 έργα.',
          'Σύνθεσε τον «Γάμο του Φίγκαρο» και τον «Μαγικό Αυλό».',
          'Πέθανε το 1791 στα 35 του χρόνια, αφήνοντας άτελεστο το Ρέκβιεμ του.'] }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'mashup', title: 'Τραγουδομπέρδεμα', points: 1,
      rules: 'Ακούστε το μπέρδεμα και γράψτε και τα τρία τραγούδια. Ένας πόντος για τον τίτλο, ένας για τον ερμηνευτή.',
      // Mashup-Dateien in public/media/songs/ ablegen. t = Titel, i = Interpret.
      // Optional: tAccept / iAccept = weitere Schreibweisen für die Vorschläge, from / to = Ausschnitt in Sekunden
      items: [
        { q: 'Μπέρδεμα 1', audio: 'songs/mashup-01.mp3', songs: [
          { t: 'Titel 1', i: 'Interpret 1' }, { t: 'Titel 2', i: 'Interpret 2' }, { t: 'Titel 3', i: 'Interpret 3' }] },
        { q: 'Μπέρδεμα 2', audio: 'songs/mashup-02.mp3', songs: [
          { t: 'Titel 1', i: 'Interpret 1' }, { t: 'Titel 2', i: 'Interpret 2' }, { t: 'Titel 3', i: 'Interpret 3' }] },
        { q: 'Μπέρδεμα 3', audio: 'songs/mashup-03.mp3', songs: [
          { t: 'Titel 1', i: 'Interpret 1' }, { t: 'Titel 2', i: 'Interpret 2' }, { t: 'Titel 3', i: 'Interpret 3' }] },
        { q: 'Μπέρδεμα 4', audio: 'songs/mashup-04.mp3', songs: [
          { t: 'Titel 1', i: 'Interpret 1' }, { t: 'Titel 2', i: 'Interpret 2' }, { t: 'Titel 3', i: 'Interpret 3' }] },
        { q: 'Μπέρδεμα 5', audio: 'songs/mashup-05.mp3', songs: [
          { t: 'Titel 1', i: 'Interpret 1' }, { t: 'Titel 2', i: 'Interpret 2' }, { t: 'Titel 3', i: 'Interpret 3' }] }
      ]
    },
    // ------------------------------------------------------------
    {
      type: 'tf', title: 'Σοβαρά τώρα;', points: 1,
      double: true, // "Letzte Chance": alle Punkte dieser Runde zählen doppelt
      rules: 'Τελευταία ευκαιρία! Αλήθεια ή ψέμα; Πατήστε στο κινητό. Σε αυτόν τον γύρο όλα μετράνε διπλά: 2 πόντοι για κάθε σωστή απάντηση.',
      items: [
        { q: 'Οι αράχνες είναι έντομα.', a: false, why: 'Είναι αραχνοειδή, έχουν οκτώ πόδια και όχι έξι όπως τα έντομα.' },
        { q: 'Το Σινικό Τείχος φαίνεται από το διάστημα με γυμνό μάτι.', a: false, why: 'Έχει πολύ μικρό πλάτος και σχεδόν το ίδιο χρώμα με το έδαφος, άρα δεν ξεχωρίζει από την τροχιά της Γης.' },
        { q: 'Η Σαχάρα είναι η μεγαλύτερη έρημος του κόσμου.', a: false, why: 'Η Ανταρκτική είναι μεγαλύτερη έρημος. Η Σαχάρα είναι η μεγαλύτερη θερμή έρημος.' },
        { q: 'Ο άνθρωπος χρησιμοποιεί μόνο το 10% του εγκεφάλου του.', a: false, why: 'Στην πράξη χρησιμοποιούμε όλες τις περιοχές του εγκεφάλου, απλώς όχι όλες ταυτόχρονα.' },
        { q: 'Το Έβερεστ είναι το ψηλότερο βουνό από τη βάση ως την κορυφή.', a: false, why: 'Το Mauna Kea στη Χαβάη έχει μεγαλύτερο ύψος από τη βάση του στον πυθμένα της θάλασσας. Το Έβερεστ είναι το ψηλότερο ως προς την επιφάνεια της θάλασσας.' },
        { q: 'Η Coca-Cola επινόησε τον κόκκινο Άι-Βασίλη.', a: false, why: 'Ο Άι-Βασίλης σε κόκκινα ρούχα υπήρχε πολύ πριν τη διαφήμιση. Η Coca-Cola μεγάλωσε ουσιαστικά τη δημοφιλή εικόνα.' },
        { q: 'Τα χταπόδια έχουν τρεις καρδιές.', a: true, why: 'Μία καρδιά περνάει αίμα στο σώμα και δύο στα βράγχια.' },
        { q: 'Ο Μπετόβεν συνέθεσε μουσική ακόμα και αφού έχασε την ακοή του.', a: true, why: 'Πολλά από τα σημαντικότερα έργα του, μεταξύ άλλων η Ενάτη Συμφωνία, γράφτηκαν όταν ήταν σχεδόν ή πλήρως κωφός.' },
        { q: 'Σε ψηλό βουνό το νερό βράζει σε χαμηλότερη θερμοκρασία από 100 °C.', a: true, why: 'Με το ύψος πέφτει η ατμοσφαιρική πίεση, άρα το νερό βράζει νωρίτερα.' },
        { q: 'Τα μωρά έχουν περισσότερα οστά από τους ενήλικες.', a: true, why: 'Συνήθως τα μωρά γεννιένται με πάνω από 300 οστά, που συγχωνεύονται στη διάρκεια της ανάπτυξης έως τα 206.' },
        { q: 'Η μπανάνα είναι τεχνικά μούρο, η φράουλα όχι.', a: true, why: 'Βοτανικά μούρο είναι καρπός με σαρκώδες περικάρπιο και σπόρους μέσα του. Η φράουλα έχει τους σπόρους της απέξω.' },
        { q: 'Το πρώτο χριστουγεννιάτικο δέντρο στην Ελλάδα στήθηκε στα ανάκτορα του Όθωνα.', a: true, why: 'Σύμφωνα με την παράδοση, το 1833 στο Ναύπλιο, με τους Βαβαρούς που έφερε ο βασιλιάς.' }
      ]
    }
  ],

  // ------------------------------------------------------------
  // ÜBERRASCHUNGSFINALE: erscheint nicht in der Rundenliste. Die Moderation startet es nach
  // der Siegerehrung ("Finale-Überraschung starten"). Dann zerspringt die Scheibe, das Siegerteam
  // wird aufgeteilt und jede Person spielt mit dem eigenen Handy.
  // kind: 'estimate' = Schätzfrage (a als Zahl, wer am nächsten dran ist, bekommt estimatePoints)
  // ohne kind      = Wissensfrage (Antwort tippen, du wertest mit ✓/✗, points)
  finale: {
    title: 'ΤΟ ΜΕΓΑΛΟ ΦΙΝΑΛΕ',
    rules: 'Εκτιμήσεις και γνώσεις. Στις εκτιμήσεις κερδίζει όποιος είναι πιο κοντά (2 πόντοι), στις ερωτήσεις γνώσεων 1 πόντος για κάθε σωστή απάντηση.',
    points: 1, estimatePoints: 2,
    items: [
      { kind: 'estimate', q: 'Πόσο ψηλός είναι ο Πύργος του Άιφελ μαζί με τις κεραίες;', unit: 'μέτρα', a: 330 },
      { q: 'Ποια είναι η πρωτεύουσα του Καναδά;', a: 'Οτάβα' },
      { kind: 'estimate', q: 'Πόσα πλήκτρα έχει ένα κανονικό πιάνο;', unit: 'πλήκτρα', a: 88 },
      { q: 'Ποιο χημικό στοιχείο έχει το σύμβολο Fe;', a: 'Σίδηρος' },
      { kind: 'estimate', q: 'Πόσο ψηλός είναι ο Μύτικας, η ψηλότερη κορυφή του Ολύμπου;', unit: 'μέτρα', a: 2918 },
      { q: 'Σε ποια πόλη γεννήθηκε ο Άγιος Νικόλαος;', a: 'Πάταρα', info: 'Στη Λυκία, στη σημερινή νοτιοδυτική Τουρκία.' },
      { kind: 'estimate', q: 'Πόσα χιλιόμετρα απέχει η Αθήνα από το Βερολίνο σε ευθεία γραμμή;', unit: 'χιλιόμετρα', a: 1800 },
      { kind: 'estimate', q: 'Σε ποια χρονιά κυκλοφόρησε το «Last Christmas» των Wham!;', unit: 'έτος', a: 1984 },
      { kind: 'estimate', q: 'Πόσα λεπτά διαρκεί η ταινία «Μόνος στο σπίτι» (1990);', unit: 'λεπτά', a: 103 }
    ]
  }
};

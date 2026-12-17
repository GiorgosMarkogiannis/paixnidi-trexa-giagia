# Τρέχα, έρχεται η γιαγιά!

3D endless runner για τον browser (κινητό και υπολογιστή). Έσπασες το τζάμι με τη μπάλα
και σε κυνηγάνε η γιαγιά με την παντόφλα και το γκρι σκυλάκι της (Cairn terrier).
Κλώτσα τη μπάλα για να σπάσεις εμπόδια, μάζευε νομίσματα και κάνε ρεκόρ.

![Τρέχα, έρχεται η γιαγιά!](preview.jpg)

## Χειρισμός

| | Υπολογιστής | Κινητό |
|---|---|---|
| Αλλαγή λωρίδας | ← → (ή A D) | σύρε αριστερά / δεξιά |
| Άλμα | ↑ (ή W) | σύρε πάνω |
| Κύλισμα | ↓ (ή S) | σύρε κάτω |
| Κλωτσιά | Space | άγγιξε την οθόνη |
| Παύση | P ή Esc | κουμπί ❚❚ |

- Η μπάλα σπάει τα μικρά εμπόδια (φράχτες, κιβώτια, γλάστρες, κάδους, πινακίδες).
  Τα αυτοκίνητα τα σπάει μόνο με τη φωτιά.
- Αν σκοντάψεις δύο φορές μέσα σε λίγα δευτερόλεπτα, σε πιάνει η γιαγιά.
- Πρόσεχε την παντόφλα όταν βγαίνει το «ΠΑΝΤΟΦΛΑ!».
- Δυνάμεις: μαγνήτης, φωτιά, ελατήριο, x2.

## Κοινές βαθμολογίες (Firebase)

Το GitHub Pages δεν αποθηκεύει δεδομένα, γι' αυτό οι κοινές βαθμολογίες χρησιμοποιούν
μια δωρεάν βάση Firebase Realtime Database. Χωρίς αυτήν, κάθε συσκευή βλέπει μόνο το δικό της ρεκόρ.

1. Μπες στο https://console.firebase.google.com με λογαριασμό Google και φτιάξε project
   (το Google Analytics δεν χρειάζεται).
2. **Build → Realtime Database → Create Database**, τοποθεσία `europe-west1`, «Start in locked mode».
3. Στην καρτέλα **Rules** βάλε τους παρακάτω κανόνες και πάτα **Publish**:

   ```json
   {
     "rules": {
       "scores": {
         ".read": true,
         "$id": {
           ".write": true,
           ".validate": "newData.hasChildren(['name', 'score']) && newData.child('name').isString() && newData.child('name').val().length > 0 && newData.child('name').val().length <= 14 && newData.child('score').isNumber() && newData.child('score').val() >= 0 && newData.child('score').val() <= 10000000"
         }
       }
     }
   }
   ```

4. Αντέγραψε τη διεύθυνση της βάσης (π.χ. `https://ONOMA-default-rtdb.europe-west1.firebasedatabase.app`)
   στο `FIREBASE_DB_URL` μέσα στο [src/config.js](src/config.js).

## Τοπική δοκιμή

Τα modules δεν φορτώνουν αν ανοίξεις το `index.html` με διπλό κλικ. Χρειάζεται ένας απλός server,
π.χ. `npx serve .` ή `python -m http.server`, και μετά άνοιγμα του `http://localhost:...`.

Προσθέτοντας `?debug` στη διεύθυνση εμφανίζονται τα σφάλματα στην οθόνη.

## Τεχνικά

- [Three.js](https://threejs.org) 0.187.0 (στον φάκελο `lib/`, άδεια MIT). Όλα τα μοντέλα,
  οι ήχοι και η μουσική φτιάχνονται με κώδικα, χωρίς εξωτερικά αρχεία.
- Χωρίς build: απλά αρχεία HTML/CSS/JS, έτοιμα για GitHub Pages.

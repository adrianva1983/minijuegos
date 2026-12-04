// Configuración web del proyecto de Firebase «MiniJuegos».
// No son secretos: identifican el proyecto. La seguridad la dan las reglas de Firestore (firestore.rules).
// Pon `null` para desactivar el login y el ranking.
export const firebaseConfig = {
  apiKey: 'AIzaSyCBxITCXrOeiVX_himpW7JtteEbiEV9B6o',
  authDomain: 'minijuegos-3b24c.firebaseapp.com',
  projectId: 'minijuegos-3b24c',
  storageBucket: 'minijuegos-3b24c.firebasestorage.app',
  messagingSenderId: '648745230848',
  appId: '1:648745230848:web:f152d9016995a336806ee5',
  // Realtime Database (Bélgica): salas de las carreras online. Reglas en database.rules.json.
  databaseURL: 'https://minijuegos-3b24c-default-rtdb.europe-west1.firebasedatabase.app',
};

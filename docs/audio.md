# Audio

Audio sintetizzato via WebAudio, senza asset esterni.

- Rottura blocco: rumore filtrato in base al materiale.
- Posizionamento blocco: impatto pietra.
- Passi, crolli e ambiente gestiti da `src/fx/AudioEngine.ts`.

Il suono viene inizializzato al primo utilizzo per rispettare le policy browser. Nella Fase 3 l'audio dell'applicazione sarà rimosso e resterà un audio minimo opzionale, disattivato per impostazione predefinita.

// Conexão com o banco de dados (Supabase). Passo a passo em SUPABASE.md.
// Use só a chave pública "anon" (Project Settings → API). Nunca a "service_role".
// Com os campos vazios, o site funciona como antes: tudo fica só neste navegador.
window.FUTSTATS_NUVEM = {
  url: 'https://jlvvkomuwpjsenfmrrat.supabase.co',
  chave: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpsdnZrb211d3Bqc2VuZm1ycmF0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyODE3MTcsImV4cCI6MjEwODg1NzcxN30.YZce6h-IHtJdW9k8lkNWGazPcmcqEJ7z6bpJGH91ThA',
  // Login com o Google: ligue (true) depois de configurar o provedor no Supabase (SUPABASE.md, passo 7).
  google: false,
  // Avisos de gol com o site fechado: chave PÚBLICA VAPID (SUPABASE.md, "Avisos de gol"). Vazio = desligado.
  vapid: '',
};

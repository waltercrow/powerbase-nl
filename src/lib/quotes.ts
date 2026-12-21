/**
 * Citações exibidas no login, sorteadas a cada visita.
 * Todas vêm do texto de ambientação (flavor text) de cartas de V:TES, traduzidas;
 * `card` é a carta de origem, para conferir o original.
 */
export type Quote = { text: string; author: string; clan?: string; card: string };

export const QUOTES: Quote[] = [
  { text: "Pois certamente é melhor reinar nas trevas do que me humilhar falsamente na luz.", author: "Caim", clan: "Fragmentos de Erciyes", card: "Venetian Conference" },
  { text: "Não matarás teu senhor nem beberás o sangue de seu coração.", author: "O Livro de Nod", card: "Amaranth" },
  { text: "Na Guerra da Gehenna, a única jogada vencedora é não jogar. Infelizmente, você não tem escolha.", author: "Theo Bell", clan: "Brujah", card: "Tension in the Ranks" },
  { text: "Em alguns casos (em muitos, ao que parece), a ilusão era bem preferível à realidade.", author: "Victoria Ash", clan: "Toreador", card: "Red Herring" },
  { text: "Sem compreensão, Kapaneus, todo o resto é só cinza e som vazio.", author: "Beckett", clan: "Gangrel", card: "Finding the Path" },
  { text: "Quem está tomado pelo pânico tem o infeliz hábito de desprezar nossas tradições de Máscara.", author: "Hardestadt", clan: "Ventrue", card: "The Unmasking" },
  { text: "O que nós decidimos é o que acontece. O resto é teatro de sombras, um espetáculo de marionetes.", author: "Francisco Domingo de Polonia", clan: "Lasombra", card: "Private Audience" },
  { text: "Não há mais surpresas. A noite tem mil olhos, e eu já vivi mil noites.", author: "Stravinsky", clan: "Tzimisce", card: "Read the Winds" },
  { text: "A sanidade é um sonho frágil.", author: "Kite", clan: "Malkavian antitribu", card: "Sleep of Reason" },
  { text: "O absurdo é a língua mais afiada.", author: "Dolphin Black", clan: "Malkavian antitribu", card: "Babble" },
  { text: "Um pensamento não dito não deixa de ser um pensamento.", author: "Parmenides", clan: "Assamita", card: "Condemnation: Mute" },
  { text: "Não insulte o crocodilo antes de atravessar o rio.", author: "Shemti", clan: "Seguidora de Set", card: "The Crocodile Temple" },
  { text: "Somos aqueles que não deixam que outros nos conduzam; não deixamos que outros vão aonde nós mesmos não iríamos.", author: "Salvador Garcia", clan: "Brujah", card: "Rant!" },
  { text: "A tempestade está chegando, ele me diz.", author: "Calebros", clan: "Nosferatu", card: "Warning Sirens" },
  { text: "É tudo cantando na minha cabeça ao mesmo tempo.", author: "Anatole", clan: "Malkavian", card: "Voice of Madness" },
  { text: "Da última vez que vi profecias assim, Constantinopla ardeu, mas de suas cinzas nasceu o Sabá. Como antes, muitos vão arder.", author: "Sascha Vykos", clan: "Tzimisce", card: "Kaymakli Fragment" },
];

export function randomQuote(): Quote {
  return QUOTES[Math.floor(Math.random() * QUOTES.length)];
}

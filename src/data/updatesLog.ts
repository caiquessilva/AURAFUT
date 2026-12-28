export interface AppUpdateEntry {
  id: string;
  date: string;
  title: string;
  summary: string;
}

// Keep every entry short, honest, and super easy for anyone to read (no technical jargon).
export const APP_UPDATES_LOG: AppUpdateEntry[] = [
  {
    id: '2026-12-28-visual-aura-redesign',
    date: 'Hoje',
    title: 'Visual refinado em todo o site',
    summary:
      'Aprimoramos iluminação de fundo, bordas metálicas sutis, respiro entre informações, transições mais suaves entre abas e uma nova linha do tempo nesta página de Log.',
  },
  {
    id: '2026-12-28-rachao-launch',
    date: 'Hoje',
    title: 'Aba Rachão com sorteio rápido e teste de 1 hora',
    summary:
      'Agora dá para digitar ou colar a lista de amigos, escolher 2, 3 ou 4 times, sortear em um toque, decidir quem começa na moeda e mandar tudo pronto no WhatsApp.',
  },
  {
    id: '2026-12-22-root-delete-champ',
    date: 'Anterior',
    title: 'Exclusão de campeonatos exclusiva do dono',
    summary:
      'Adicionamos o botão para apagar campeonatos com confirmação de segurança na aba Torneios, liberado apenas para a conta principal do app.',
  },
  {
    id: '2026-12-22-aura-anthem-audio',
    date: 'Hoje',
    title: 'Trilha de entrada mais forte e envolvente',
    summary:
      'A música da tela de cadastro agora tem batida mais firme, metais de estádio, coro sombrio e drop rápido para colocar todo mundo no clima dos campeonatos.',
  },
  {
    id: '2026-12-22-solo-aura-entry',
    date: 'Hoje',
    title: 'Tela de entrada no padrão oficial com visual de anime',
    summary:
      'A tela de criar conta e entrar agora segue o mesmo topo e espaçamento das outras páginas, adaptada para Android, iPhone e PC, mantendo as cores oficiais preto, branco e dourado com clima de anime e botão para ligar ou mutar o som.',
  },
  {
    id: '2026-12-22-install-app',
    date: 'Hoje',
    title: 'Instale como aplicativo no celular',
    summary:
      'Agora você pode salvar o AURA FUT na tela inicial do Android e do iPhone, abrindo direto como um app e com aviso quando faltar internet.',
  },
  {
    id: '2026-12-22-64-teams',
    date: 'Hoje',
    title: 'Torneios com até 64 times',
    summary:
      'Aumentamos o limite dos campeonatos para aceitar disputas grandes com 48 ou 64 equipes, incluindo fase de 32-avos no mata-mata.',
  },
  {
    id: '2026-12-22-whatsapp-calendar',
    date: 'Hoje',
    title: 'WhatsApp e agenda em um toque',
    summary:
      'Agora dá para mandar convites privados, avisar o time sobre o jogo com os coletes e salvar a partida direto na agenda do celular.',
  },
  {
    id: '2026-12-21-security-log',
    date: 'Hoje',
    title: 'Mais segurança e aba Log',
    summary:
      'Reforçamos a proteção contra invasões e tentativas de senha, e criamos esta aba para você acompanhar todas as novidades de forma simples.',
  },
  {
    id: '2026-12-21-sponsors-marquee',
    date: 'Hoje',
    title: 'Vitrine de patrocinadores',
    summary:
      'Adicionamos uma faixa animada com espaços para marcas apoiarem os campeonatos e aparecerem para todo mundo.',
  },
  {
    id: '2026-12-21-auto-audio',
    date: 'Hoje',
    title: 'Clima de estádio na entrada',
    summary:
      'A tela de cadastro agora toca um instrumental automático para entrar no clima do jogo logo ao abrir o site.',
  },
  {
    id: '2026-12-21-smart-alerts',
    date: 'Hoje',
    title: 'Avisos com seus jogos diretos',
    summary:
      'Não precisa mais procurar seu time na tabela. Na liga aparecem os 3 próximos jogos e no mata-mata aparece só o jogo principal da fase.',
  },
  {
    id: '2026-12-21-mobile-polish',
    date: 'Hoje',
    title: 'Visual ajustado para celular e PC',
    summary:
      'Textos, botões, imagens e barras ficaram padronizados para funcionar direitinho no Android, no iPhone e no computador.',
  },
  {
    id: '2026-12-21-clean-titles',
    date: 'Hoje',
    title: 'Títulos mais limpos',
    summary:
      'Retiramos ícones pequenos repetidos para deixar os nomes das abas mais claros e fáceis de ler.',
  },
  {
    id: '2026-12-21-theme-instant',
    date: 'Hoje',
    title: 'Troca rápida entre Preto e Branco',
    summary:
      'Mudar a cor do aplicativo agora acontece na hora, com um efeito suave saindo direto do botão.',
  },
  {
    id: '2026-12-21-private-code',
    date: 'Hoje',
    title: 'Código único para torneio privado',
    summary:
      'Campeonatos privados usam um código curto de 8 letras e números que vale por 20 minutos e funciona apenas uma vez.',
  },
];

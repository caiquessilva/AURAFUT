import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { LIMITS, sanitizeCrestBuilder, sanitizeText } from './validation';
import {
  addDaysIso as addBrasiliaDaysIso,
  formatBrasiliaDayFromIso,
  getBrasiliaTodayIso,
} from './schedule';
import {
  Challenge,
  Championship,
  CrestBuilderConfig,
  Modality,
  Team,
} from '../types';

interface SampleClubTemplate {
  slug: string;
  name: string;
  bio: string;
  crestBuilder: CrestBuilderConfig;
  extraSlots: string[];
  availabilityNote: string;
  formatOffset?: Modality;
}

const SAMPLE_CLUBS: SampleClubTemplate[] = [
  {
    slug: 'atletico_picanha',
    name: 'Atlético Picanha FC',
    bio: 'Time ofensivo de futebol raiz criado na resenha pós-jogo. Ataque rápido pelas pontas e churrasco garantido após o apito final.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#991B1B',
      secondaryColor: '#0B0E14',
      accentColor: '#F5B700',
      icon: 'flame',
      initials: 'APF',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'qua:noite'],
    availabilityNote: 'Mando na Arena Brasa, preferência por sábado à tarde.',
  },
  {
    slug: 'real_boteco',
    name: 'Real Boteco EC',
    bio: 'Clube tradicional de amigos da cidade, conhecido pelo toque de bola cadenciado, zaga experiente e camisa pesada nos torneios locais.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#1D4ED8',
      secondaryColor: '#0F172A',
      accentColor: '#F5B700',
      icon: 'crown',
      initials: 'RBE',
    },
    extraSlots: ['sab:manha', 'sab:tarde'],
    availabilityNote: 'Joga somente aos sábados (manhã ou tarde).',
  },
  {
    slug: 'borussia_resenha',
    name: 'Borussia da Resenha',
    bio: 'Equipe jovem e intensa que aposta em marcação pressão desde o primeiro minuto e contra-ataques em alta velocidade.',
    crestBuilder: {
      shape: 'hexagon',
      primaryColor: '#F5B700',
      secondaryColor: '#0B0E14',
      accentColor: '#FFFFFF',
      icon: 'bolt',
      initials: 'BDR',
    },
    extraSlots: ['sab:tarde', 'dom:tarde'],
    availabilityNote: 'Disponível sábado à tarde e domingo à tarde.',
  },
  {
    slug: 'bayern_muniqueira',
    name: 'Bayern de Muniqueira',
    bio: 'Bicampeão de festivais regionais. Elenco entrosado há 5 temporadas com forte jogo aéreo e cobranças de falta ensaiadas.',
    crestBuilder: {
      shape: 'circle',
      primaryColor: '#7C2D12',
      secondaryColor: '#FFFFFF',
      accentColor: '#F5B700',
      icon: 'star',
      initials: 'BDM',
    },
    extraSlots: ['dom:manha', 'dom:tarde'],
    availabilityNote: 'Joga somente aos domingos (manhã ou tarde).',
  },
  {
    slug: 'inter_milanesa',
    name: 'Inter de Milanesa',
    bio: 'Defesa sólida que sofre poucos gols e meio-campo marcador. Sempre busca amistosos e campeonatos organizados com tabela fixa.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#1D4ED8',
      secondaryColor: '#0B0E14',
      accentColor: '#38BDF8',
      icon: 'shield',
      initials: 'IMN',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'seg:noite'],
    availabilityNote: 'Preferência por campo gramado sintético aos sábados.',
  },
  {
    slug: 'paris_saint_cerveja',
    name: 'Paris Saint-Cerveja',
    bio: 'Futebol alegre, dribles curtos e artilharia afiada. Fundado em 2021 para reunir a galera da faculdade e do trabalho em campeonatos.',
    crestBuilder: {
      shape: 'circle',
      primaryColor: '#0F172A',
      secondaryColor: '#991B1B',
      accentColor: '#F5B700',
      icon: 'crown',
      initials: 'PSC',
    },
    extraSlots: ['qua:noite', 'sab:noite', 'dom:tarde'],
    availabilityNote: 'Jogamos bem no horário noturno ou domingo à tarde.',
  },
  {
    slug: 'uniao_vila_nova',
    name: 'União Vila Nova',
    bio: 'Clube comunitário organizado com elenco completo, uniformes numerados e presença constante nos principais torneios da região.',
    crestBuilder: {
      shape: 'hexagon',
      primaryColor: '#166534',
      secondaryColor: '#0B0E14',
      accentColor: '#10B981',
      icon: 'ball',
      initials: 'UVN',
    },
    extraSlots: ['sab:manha', 'sab:tarde', 'dom:manha'],
    availabilityNote: 'Arena Vila Nova · disponível sábado e domingo.',
  },
  {
    slug: 'juventude_alvorada',
    name: 'Juventude Alvorada',
    bio: 'Equipe tradicional da zona norte com forte base jovem, transição rápida e torcida fiel nos torneios de fim de semana.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#047857',
      secondaryColor: '#FFFFFF',
      accentColor: '#F5B700',
      icon: 'star',
      initials: 'JVA',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'qui:noite'],
    availabilityNote: 'Preferência por sábado à tarde na Arena Alvorada.',
  },
  {
    slug: 'sporting_varzea',
    name: 'Sporting da Várzea',
    bio: 'Clube aguerrido de futebol amador focado em bola parada e defesa compacta contra grandes adversários.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#15803D',
      secondaryColor: '#0B0E14',
      accentColor: '#FFFFFF',
      icon: 'shield',
      initials: 'SDV',
    },
    extraSlots: ['dom:manha', 'dom:tarde'],
    availabilityNote: 'Joga somente aos domingos (manhã e tarde).',
  },
  {
    slug: 'ajax_jardins',
    name: 'Ajax dos Jardins',
    bio: 'Time técnico que prioriza posse de bola, tabelas curtas e ofensividade em todas as competições locais.',
    crestBuilder: {
      shape: 'circle',
      primaryColor: '#DC2626',
      secondaryColor: '#FFFFFF',
      accentColor: '#0B0E14',
      icon: 'bolt',
      initials: 'ADJ',
    },
    extraSlots: ['sab:manha', 'qua:noite', 'dom:tarde'],
    availabilityNote: 'Quadra Jardins · disponível quartas à noite.',
  },
  {
    slug: 'liverpool_leste',
    name: 'Liverpool da Leste',
    bio: 'Time intenso da zona leste que nunca desiste até o apito final e aposta no preparo físico coletivo.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#B91C1C',
      secondaryColor: '#0F172A',
      accentColor: '#F5B700',
      icon: 'flame',
      initials: 'LDL',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'sex:noite'],
    availabilityNote: 'Campo Leste · disponibilidade ampla nos finais de semana.',
  },
  {
    slug: 'chelsea_bairro',
    name: 'Chelsea do Bairro',
    bio: 'Esquadrão azul organizado com uniforme completo e defesa sólida nos campeonatos regionais.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#1E40AF',
      secondaryColor: '#FFFFFF',
      accentColor: '#38BDF8',
      icon: 'crown',
      initials: 'CDB',
    },
    extraSlots: ['sab:manha', 'dom:tarde', 'seg:noite'],
    availabilityNote: 'Mando na Arena Azul aos sábados de manhã.',
  },
  {
    slug: 'arsenal_sul',
    name: 'Arsenal Zona Sul',
    bio: 'Clube rápido pelos lados do campo, fundado por ex-atletas colegiais que disputam ligas e copas.',
    crestBuilder: {
      shape: 'hexagon',
      primaryColor: '#991B1B',
      secondaryColor: '#F5B700',
      accentColor: '#FFFFFF',
      icon: 'bolt',
      initials: 'AZS',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'qui:noite'],
    availabilityNote: 'Arena Sul · preferimos jogos sábado à tarde.',
  },
  {
    slug: 'milan_ponte',
    name: 'Milan da Ponte',
    bio: 'Time veterano respeitado pela disciplina tática, toque de primeira e tradição em decisões de mata-mata.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#7F1D1D',
      secondaryColor: '#0B0E14',
      accentColor: '#F5B700',
      icon: 'star',
      initials: 'MDP',
    },
    extraSlots: ['dom:manha', 'sab:noite', 'qua:noite'],
    availabilityNote: 'Campo da Ponte · domingos de manhã.',
  },
  {
    slug: 'barcelona_centro',
    name: 'Barcelona Central',
    bio: 'Equipe focada em futebol envolvente e controle do meio-campo para campeonatos de pontos corridos.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#1D4ED8',
      secondaryColor: '#991B1B',
      accentColor: '#F5B700',
      icon: 'ball',
      initials: 'BRC',
    },
    extraSlots: ['sab:tarde', 'dom:tarde', 'ter:noite'],
    availabilityNote: 'Arena Central · disponibilidade em quase todos os turnos.',
  },
  {
    slug: 'juventus_parque',
    name: 'Juventus do Parque',
    bio: 'Elenco equilibrado entre juventude e experiência, com histórico de boas campanhas defensivas.',
    crestBuilder: {
      shape: 'hexagon',
      primaryColor: '#18181B',
      secondaryColor: '#FFFFFF',
      accentColor: '#10B981',
      icon: 'shield',
      initials: 'JDP',
    },
    extraSlots: ['sab:manha', 'dom:manha', 'sex:noite'],
    availabilityNote: 'Parque Municipal · sábado ou domingo pela manhã.',
  },
  {
    slug: 'napoli_praia',
    name: 'Napoli Litoral',
    bio: 'Futebol alegre, camisa celeste e contra-ataque veloz nas disputas de society e campo.',
    crestBuilder: {
      shape: 'circle',
      primaryColor: '#0284C7',
      secondaryColor: '#FFFFFF',
      accentColor: '#0B0E14',
      icon: 'star',
      initials: 'NPL',
    },
    extraSlots: ['sab:tarde', 'dom:tarde', 'qui:noite'],
    availabilityNote: 'Disponível tardes de sábado e domingo.',
  },
  {
    slug: 'roma_colina',
    name: 'Roma da Colina',
    bio: 'Time vibrante de bairro com foco em jogos competitivos e resenha organizada após as partidas.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#7C2D12',
      secondaryColor: '#F5B700',
      accentColor: '#FFFFFF',
      icon: 'crown',
      initials: 'RDC',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'seg:noite'],
    availabilityNote: 'Arena Colina · finais de semana.',
  },
  {
    slug: 'porto_ribeira',
    name: 'Porto da Ribeira',
    bio: 'Clube tradicional com elenco fechado há 4 anos, sempre presente nas fases finais de torneios eliminatórios.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#1E3A8A',
      secondaryColor: '#FFFFFF',
      accentColor: '#38BDF8',
      icon: 'shield',
      initials: 'PDR',
    },
    extraSlots: ['sab:manha', 'dom:manha', 'qua:noite'],
    availabilityNote: 'Quadra Ribeira · manhãs de fim de semana.',
  },
  {
    slug: 'benfica_industrial',
    name: 'Benfica Industrial',
    bio: 'Time formado por colegas de empresa que evoluiu para um dos elencos mais regulares da cidade.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#B91C1C',
      secondaryColor: '#FFFFFF',
      accentColor: '#F5B700',
      icon: 'flame',
      initials: 'BFI',
    },
    extraSlots: ['ter:noite', 'qui:noite', 'sab:tarde'],
    availabilityNote: 'Jogos noturnos durante a semana e sábado à tarde.',
  },
  {
    slug: 'sevilha_lagoa',
    name: 'Sevilha da Lagoa',
    bio: 'Equipe especialista em mata-mata, forte em disputas equilibradas e marcação no meio-campo.',
    crestBuilder: {
      shape: 'hexagon',
      primaryColor: '#DC2626',
      secondaryColor: '#FFFFFF',
      accentColor: '#0B0E14',
      icon: 'crown',
      initials: 'SDL',
    },
    extraSlots: ['sab:tarde', 'dom:tarde', 'sex:noite'],
    availabilityNote: 'Complexo Lagoa · sábados e domingos.',
  },
  {
    slug: 'valencia_morro',
    name: 'Valência do Morro',
    bio: 'Clube rápido e criativo que aposta na força do coletivo e em jogos limpos e bem organizados.',
    crestBuilder: {
      shape: 'circle',
      primaryColor: '#EA580C',
      secondaryColor: '#0B0E14',
      accentColor: '#FFFFFF',
      icon: 'bolt',
      initials: 'VDM',
    },
    extraSlots: ['sab:manha', 'dom:manha', 'qui:noite'],
    availabilityNote: 'Arena Morro · sábados pela manhã.',
  },
  {
    slug: 'monaco_serra',
    name: 'Mônaco da Serra',
    bio: 'Time leve de toque rápido e excelente aproveitamento em bolas paradas e contra-ataques.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#991B1B',
      secondaryColor: '#FFFFFF',
      accentColor: '#F5B700',
      icon: 'star',
      initials: 'MDS',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'qua:noite'],
    availabilityNote: 'Campo da Serra · sábados à tarde.',
  },
  {
    slug: 'lyon_avenida',
    name: 'Lyon da Avenida',
    bio: 'Clube jovem de futebol society com elenco numeroso e disponibilidade para ligas completas.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#1D4ED8',
      secondaryColor: '#FFFFFF',
      accentColor: '#DC2626',
      icon: 'ball',
      initials: 'LDA',
    },
    extraSlots: ['sab:noite', 'dom:tarde', 'ter:noite'],
    availabilityNote: 'Arena Avenida · sábados à noite ou domingos.',
  },
  {
    slug: 'celtic_bosque',
    name: 'Celtic do Bosque',
    bio: 'Esquadrão alviverde com marcação firme e grande entrosamento entre defesa e ataque.',
    crestBuilder: {
      shape: 'circle',
      primaryColor: '#15803D',
      secondaryColor: '#FFFFFF',
      accentColor: '#10B981',
      icon: 'shield',
      initials: 'CDB',
    },
    extraSlots: ['sab:manha', 'dom:manha', 'sex:noite'],
    availabilityNote: 'Campo do Bosque · domingos pela manhã.',
  },
  {
    slug: 'rangers_campo',
    name: 'Rangers do Campo',
    bio: 'Time tradicional de camisa azul marinho que disputa campeonatos locais com foco em regularidade.',
    crestBuilder: {
      shape: 'hexagon',
      primaryColor: '#1E3A8A',
      secondaryColor: '#DC2626',
      accentColor: '#FFFFFF',
      icon: 'star',
      initials: 'RDC',
    },
    extraSlots: ['sab:tarde', 'dom:tarde', 'seg:noite'],
    availabilityNote: 'Arena Campo Grande · fins de semana.',
  },
  {
    slug: 'feyenoord_estacao',
    name: 'Feyenoord Estação',
    bio: 'Equipe física e organizada, famosa pelos jogos disputados na região da estação ferroviária.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#B91C1C',
      secondaryColor: '#0B0E14',
      accentColor: '#FFFFFF',
      icon: 'flame',
      initials: 'FDE',
    },
    extraSlots: ['qua:noite', 'sab:tarde', 'dom:manha'],
    availabilityNote: 'Quadra Estação · quartas e sábados.',
  },
  {
    slug: 'leipzig_norte',
    name: 'Leipzig Zona Norte',
    bio: 'Time veloz com foco em transição ofensiva e elenco completo para torneios de até 32 clubes.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#DC2626',
      secondaryColor: '#FFFFFF',
      accentColor: '#F5B700',
      icon: 'bolt',
      initials: 'LZN',
    },
    extraSlots: ['ter:noite', 'sab:manha', 'dom:tarde'],
    availabilityNote: 'Arena Norte · sábado e terça à noite.',
  },
  {
    slug: 'atalanta_vitoria',
    name: 'Atalanta Vitória',
    bio: 'Clube ofensivo que busca sempre o gol desde o apito inicial em partidas de liga e copa.',
    crestBuilder: {
      shape: 'hexagon',
      primaryColor: '#1D4ED8',
      secondaryColor: '#0B0E14',
      accentColor: '#38BDF8',
      icon: 'bolt',
      initials: 'ATV',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'qui:noite'],
    availabilityNote: 'Campo Vitória · sábados à tarde.',
  },
  {
    slug: 'villarreal_ouro',
    name: 'Villarreal Ouro',
    bio: 'Time amarelo disciplinado, com meio-campo criativo e ótima saída de bola.',
    crestBuilder: {
      shape: 'circle',
      primaryColor: '#CA8A04',
      secondaryColor: '#0F172A',
      accentColor: '#FFFFFF',
      icon: 'crown',
      initials: 'VLO',
    },
    extraSlots: ['sab:manha', 'dom:tarde', 'sex:noite'],
    availabilityNote: 'Arena Ouro · domingo à tarde.',
  },
  {
    slug: 'bilbao_ferro',
    name: 'Bilbao Ferroviário',
    bio: 'Equipe tradicional da várzea com forte jogo coletivo e elenco fiel há várias temporadas.',
    crestBuilder: {
      shape: 'shield',
      primaryColor: '#991B1B',
      secondaryColor: '#FFFFFF',
      accentColor: '#0B0E14',
      icon: 'shield',
      initials: 'BFR',
    },
    extraSlots: ['sab:tarde', 'dom:manha', 'seg:noite'],
    availabilityNote: 'Estádio Ferroviário · manhãs de domingo.',
  },
  {
    slug: 'estrela_aurora',
    name: 'Estrela da Aurora',
    bio: 'Clube de bairro recém-formado com jovens atletas rápidos e muita disposição nos campeonatos.',
    crestBuilder: {
      shape: 'crest',
      primaryColor: '#047857',
      secondaryColor: '#0B0E14',
      accentColor: '#10B981',
      icon: 'star',
      initials: 'EDA',
    },
    extraSlots: ['sab:tarde', 'dom:tarde', 'qua:noite'],
    availabilityNote: 'Quadra Aurora · sábado e domingo.',
  },
];

export async function seedSampleTeamsForClub(
  uid: string,
  referenceTeam: Team | null,
  existingTeamsMap: Record<string, Team>,
  maxToCreate = 7
): Promise<Team[]> {
  const existingNames = new Set(
    Object.values(existingTeamsMap).map((t) => t.name.trim().toLowerCase())
  );
  const uidSuffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'club';
  const refSlots = referenceTeam?.availability.slice(0, 2) || ['sab:tarde', 'dom:manha'];

  const created: Team[] = [];
  const batch = writeBatch(db);

  for (const tpl of SAMPLE_CLUBS) {
    if (created.length >= maxToCreate) break;

    const teamId = `demo_${tpl.slug}_${uidSuffix}`;
    if (
      existingTeamsMap[teamId] ||
      existingNames.has(tpl.name.trim().toLowerCase())
    ) {
      continue;
    }

    const mergedSlots = (
      tpl.extraSlots.length > 0 ? tpl.extraSlots : refSlots
    ).slice(0, LIMITS.AVAILABILITY_MAX);

    const teamData: Omit<Team, 'id'> = {
      ownerId: uid,
      name: sanitizeText(tpl.name, LIMITS.TEAM_NAME_MAX),
      city: sanitizeText(referenceTeam?.city || 'São Paulo - SP', LIMITS.CITY_MAX),
      bio: sanitizeText(tpl.bio, LIMITS.BIO_MAX),
      preferredFormat: referenceTeam?.preferredFormat || 'society',
      crestType: 'builder',
      crestImageUrl: '',
      crestBuilder: sanitizeCrestBuilder(
        tpl.crestBuilder,
        tpl.crestBuilder.initials
      ),
      availability: mergedSlots.length > 0 ? mergedSlots : ['sab:tarde', 'dom:manha'],
      availabilityNote: sanitizeText(
        tpl.availabilityNote,
        LIMITS.AVAILABILITY_NOTE_MAX
      ),
    };

    batch.set(doc(db, 'teams', teamId), {
      ...teamData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    existingNames.add(teamData.name.trim().toLowerCase());
    created.push({ id: teamId, ...teamData });
  }

  // Fallback generator if all 32 named templates already exist and more slots are requested
  let fallbackIndex = 1;
  while (created.length < maxToCreate && fallbackIndex <= 40) {
    const teamId = `demo_clube_${fallbackIndex}_${uidSuffix}`;
    const name = `Atlético Regional ${fallbackIndex}`;
    fallbackIndex += 1;
    if (existingTeamsMap[teamId] || existingNames.has(name.toLowerCase())) {
      continue;
    }

    const teamData: Omit<Team, 'id'> = {
      ownerId: uid,
      name: sanitizeText(name, LIMITS.TEAM_NAME_MAX),
      city: sanitizeText(referenceTeam?.city || 'São Paulo - SP', LIMITS.CITY_MAX),
      bio: sanitizeText(
        'Equipe participante criada para completar chaves e simular jogos oficiais no torneio.',
        LIMITS.BIO_MAX
      ),
      preferredFormat: referenceTeam?.preferredFormat || 'society',
      crestType: 'builder',
      crestImageUrl: '',
      crestBuilder: sanitizeCrestBuilder(
        {
          shape: 'shield',
          primaryColor: '#166534',
          secondaryColor: '#0B0E14',
          accentColor: '#10B981',
          icon: 'ball',
          initials: `AR${fallbackIndex - 1}`.slice(0, 4),
        },
        'AR'
      ),
      availability: refSlots.length > 0 ? refSlots : ['sab:tarde', 'dom:manha'],
      availabilityNote: 'Disponível nos horários da competição.',
    };

    batch.set(doc(db, 'teams', teamId), {
      ...teamData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    existingNames.add(name.toLowerCase());
    created.push({ id: teamId, ...teamData });
  }

  if (created.length > 0) {
    await batch.commit();
  }

  return created;
}

export async function enrollFictionalTeamsInChampionship(
  uid: string,
  champ: Championship,
  existingTeamsMap: Record<string, Team>,
  referenceTeam: Team | null
): Promise<{
  createdTeams: Team[];
  addedTeamIds: string[];
  updatedChamp: Championship;
}> {
  const spotsLeft = Math.max(0, champ.maxTeams - champ.teamIds.length);
  if (spotsLeft === 0) {
    return { createdTeams: [], addedTeamIds: [], updatedChamp: champ };
  }

  const availableExisting = Object.values(existingTeamsMap)
    .filter((t) => !champ.teamIds.includes(t.id))
    .slice(0, spotsLeft);

  const stillNeeded = Math.max(0, spotsLeft - availableExisting.length);
  const createdTeams =
    stillNeeded > 0
      ? await seedSampleTeamsForClub(uid, referenceTeam, existingTeamsMap, stillNeeded)
      : [];

  const addedTeamIds = [
    ...availableExisting.map((t) => t.id),
    ...createdTeams.map((t) => t.id),
  ].slice(0, spotsLeft);

  if (addedTeamIds.length === 0) {
    return { createdTeams, addedTeamIds: [], updatedChamp: champ };
  }

  const nextTeamIds = [...champ.teamIds, ...addedTeamIds];
  const updateBatch = writeBatch(db);
  updateBatch.update(doc(db, 'championships', champ.id), {
    teamIds: nextTeamIds,
    updatedAt: serverTimestamp(),
  });
  await updateBatch.commit();

  return {
    createdTeams,
    addedTeamIds,
    updatedChamp: {
      ...champ,
      teamIds: nextTeamIds,
    },
  };
}

export async function seedSampleChampionshipIfNeeded(
  uid: string,
  referenceTeam: Team,
  allTeams: Team[]
): Promise<Championship | null> {
  const otherTeams = allTeams.filter((t) => t.id !== referenceTeam.id);
  if (otherTeams.length === 0) return null;

  const uidSuffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'champ';
  const champId = `demo_copa_resenha_${uidSuffix}`;
  const cityShort = (referenceTeam.city || 'AURA FUT').split('-')[0].trim();

  const enrolledIds = [
    referenceTeam.id,
    ...otherTeams.slice(0, 3).map((t) => t.id),
  ];

  // Note: Firestore rules for non-admin championship creation enforce teamIds.size() == 1 on create,
  // then organizer can update teamIds in open status! So we create with [referenceTeam.id] and update
  // in a second step or batch? Security rules check `exists(/teams/...)` and `teamIds.size() == 1` on create.
  // Doing create then update in two clean sequential commits works cleanly for every user role!
  const baseChamp: Omit<Championship, 'id'> = {
    organizerId: uid,
    organizerTeamId: referenceTeam.id,
    name: sanitizeText(`Copa Resenha ${cityShort}`, LIMITS.CHAMP_NAME_MAX),
    city: sanitizeText(referenceTeam.city || 'São Paulo - SP', LIMITS.CITY_MAX),
    format: 'league',
    modality: referenceTeam.preferredFormat || 'society',
    maxTeams: 8,
    teamIds: [referenceTeam.id],
    preferredDays: ['sab', 'dom'],
    description: sanitizeText(
      `Campeonato de pontos corridos reunindo ${referenceTeam.name} e clubes convidados da região.`,
      LIMITS.CHAMP_DESC_MAX
    ),
    status: 'open',
  };

  const batchCreate = writeBatch(db);
  batchCreate.set(doc(db, 'championships', champId), {
    ...baseChamp,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await batchCreate.commit();

  if (enrolledIds.length > 1) {
    const batchEnroll = writeBatch(db);
    batchEnroll.update(doc(db, 'championships', champId), {
      teamIds: enrolledIds,
      updatedAt: serverTimestamp(),
    });
    await batchEnroll.commit();
  }

  return {
    id: champId,
    ...baseChamp,
    teamIds: enrolledIds,
  };
}

function addDaysIso(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function seedSampleChallengesIfNeeded(
  uid: string,
  referenceTeam: Team,
  allTeams: Team[]
): Promise<Challenge[]> {
  const ownedRivals = allTeams.filter(
    (t) => t.id !== referenceTeam.id && t.ownerId === uid
  );
  if (ownedRivals.length === 0) return [];

  const uidSuffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'chal';
  const cityShort = (referenceTeam.city || 'Arena').split('-')[0].trim();

  const specs = [
    {
      id: `demo_chal_in_1_${uidSuffix}`,
      challenger: ownedRivals[0],
      challenged: referenceTeam,
      proposedDate: addDaysIso(3),
      proposedTime: '20:00',
      location: `Arena ${cityShort} · Campo 1`,
      message: 'Bora fazer um amistoso valendo a resenha da semana?',
    },
    ...(ownedRivals[1]
      ? [
          {
            id: `demo_chal_in_2_${uidSuffix}`,
            challenger: ownedRivals[1],
            challenged: referenceTeam,
            proposedDate: addDaysIso(6),
            proposedTime: '16:00',
            location: `Complexo ${cityShort}`,
            message: 'Estamos com o elenco completo no sábado. Aceita o desafio?',
          },
        ]
      : []),
    {
      id: `demo_chal_out_1_${uidSuffix}`,
      challenger: referenceTeam,
      challenged: ownedRivals[2] || ownedRivals[0],
      proposedDate: addDaysIso(10),
      proposedTime: '19:30',
      location: `Quadra Central · ${cityShort}`,
      message: 'Desafio oficial enviado pela nossa diretoria.',
    },
  ];

  const batch = writeBatch(db);
  const created: Challenge[] = [];

  for (const s of specs) {
    const payload: Omit<Challenge, 'id'> = {
      challengerTeamId: s.challenger.id,
      challengerTeamName: sanitizeText(s.challenger.name, LIMITS.TEAM_NAME_MAX),
      challengerOwnerId: s.challenger.ownerId,
      challengedTeamId: s.challenged.id,
      challengedTeamName: sanitizeText(s.challenged.name, LIMITS.TEAM_NAME_MAX),
      challengedOwnerId: s.challenged.ownerId,
      proposedDate: s.proposedDate,
      proposedTime: s.proposedTime,
      location: sanitizeText(s.location, 100),
      message: sanitizeText(s.message, 200),
      status: 'pending',
    };
    batch.set(doc(db, 'challenges', s.id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    created.push({ id: s.id, ...payload });
  }

  await batch.commit();
  return created;
}

export async function seedShowcaseLeagueWithRecentWinners(
  uid: string,
  teams: Team[]
): Promise<Championship | null> {
  const owned = teams.filter((t) => t.ownerId === uid);
  if (owned.length < 4) return null;

  const [t0, t1, t2, t3] = owned;
  const uidSuffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'show';
  const champId = `demo_liga_destaque_${uidSuffix}`;
  const cityShort = (t0.city || 'São Paulo').split('-')[0].trim();

  const champBase: Omit<Championship, 'id'> = {
    organizerId: uid,
    organizerTeamId: t0.id,
    name: sanitizeText(`Liga Destaque ${cityShort}`, LIMITS.CHAMP_NAME_MAX),
    city: sanitizeText(t0.city || 'São Paulo - SP', LIMITS.CITY_MAX),
    format: 'league',
    modality: t0.preferredFormat || 'society',
    maxTeams: 8,
    teamIds: [t0.id],
    preferredDays: ['sab', 'dom'],
    description: sanitizeText(
      'Competição regional em andamento com clubes em destaque na temporada.',
      LIMITS.CHAMP_DESC_MAX
    ),
    status: 'open',
  };

  // Step 1: Create open championship with organizerTeamId
  const b1 = writeBatch(db);
  b1.set(doc(db, 'championships', champId), {
    ...champBase,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await b1.commit();

  // Step 2: Enroll 4 clubs
  const enrolledIds = [t0.id, t1.id, t2.id, t3.id];
  const b2 = writeBatch(db);
  b2.update(doc(db, 'championships', champId), {
    teamIds: enrolledIds,
    updatedAt: serverTimestamp(),
  });
  await b2.commit();

  // Step 3: Transition to ongoing and add recent finished results
  const b3 = writeBatch(db);
  b3.update(doc(db, 'championships', champId), {
    status: 'ongoing',
    updatedAt: serverTimestamp(),
  });

  const todayBrt = getBrasiliaTodayIso();
  const sampleMatches = [
    {
      id: `demo_m1_${uidSuffix}`,
      round: 1,
      home: t0,
      away: t1,
      homeScore: 3,
      awayScore: 1,
      day: formatBrasiliaDayFromIso(addBrasiliaDaysIso(todayBrt, -7)),
      time: '15:30 (BRT)',
      status: 'finished' as const,
    },
    {
      id: `demo_m2_${uidSuffix}`,
      round: 1,
      home: t3,
      away: t2,
      homeScore: 2,
      awayScore: 0,
      day: formatBrasiliaDayFromIso(addBrasiliaDaysIso(todayBrt, -6)),
      time: '09:30 (BRT)',
      status: 'finished' as const,
    },
    {
      id: `demo_m3_${uidSuffix}`,
      round: 2,
      home: t0,
      away: t3,
      homeScore: 2,
      awayScore: 1,
      day: formatBrasiliaDayFromIso(addBrasiliaDaysIso(todayBrt, -1)),
      time: '16:00 (BRT)',
      status: 'finished' as const,
    },
    {
      id: `demo_m4_${uidSuffix}`,
      round: 2,
      home: t1,
      away: t2,
      homeScore: 0,
      awayScore: 0,
      day: formatBrasiliaDayFromIso(addBrasiliaDaysIso(todayBrt, 2)),
      time: '10:30 (BRT)',
      status: 'scheduled' as const,
    },
  ];

  for (const m of sampleMatches) {
    b3.set(doc(db, 'championships', champId, 'matches', m.id), {
      championshipId: champId,
      organizerId: uid,
      round: m.round,
      homeTeamId: m.home.id,
      awayTeamId: m.away.id,
      homeTeamName: sanitizeText(m.home.name, LIMITS.TEAM_NAME_MAX),
      awayTeamName: sanitizeText(m.away.name, LIMITS.TEAM_NAME_MAX),
      scheduledDay: m.day,
      scheduledTime: m.time,
      location: sanitizeText(`${cityShort} · Arena Central`, 100),
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      observation: '',
      status: m.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await b3.commit();

  return {
    id: champId,
    ...champBase,
    teamIds: enrolledIds,
    status: 'ongoing',
  };
}



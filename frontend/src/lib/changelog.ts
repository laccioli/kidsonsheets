export interface ChangelogItem {
  title?: string
  text: string
}

export interface ChangelogSection {
  title: string
  items: ChangelogItem[]
}

export interface ChangelogEntry {
  version: string
  date: string
  /** Lista corrida, para atualização pequena. */
  items?: ChangelogItem[]
  /** Tópicos com título, para atualização grande. */
  sections?: ChangelogSection[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.28',
    date: '2026-12-22',
    items: [
      {
        title: 'Modo escuro',
        text: 'A barra do topo ganhou uma chave com um sol que vira uma lua dormindo. No modo escuro, o papel das fichas, das mesas, do escudo e do caderno fica cor de ameixa, com estrelas no fundo. A escolha fica guardada no navegador, e a impressão continua clara. No celular, a chave fica no menu.',
      },
      {
        title: 'Cartões em pilha no escudo do mestre',
        text: 'O cartão expandido agora cresce do próprio lugar e cobre os vizinhos, que ficam atrás como numa pilha. No topo aparecem marca-páginas coloridos para trocar de cartão sem recolher, incluindo o gerador de nomes.',
      },
    ],
  },
  {
    version: '1.27',
    date: '2026-12-22',
    items: [
      {
        title: 'Expandir e recolher no escudo do mestre',
        text: 'Cenas planejadas, notas secretas, pistas, NPCs da cena, rumores e ameaças ganharam um botão que abre o cartão na altura toda da coluna. Nas cenas planejadas, a descrição aparece inteira. Clicar de novo volta ao tamanho normal.',
      },
    ],
  },
  {
    version: '1.26',
    date: '2026-12-20',
    sections: [
      {
        title: 'Escudo do mestre',
        items: [
          {
            title: 'Quatro guias',
            text: 'Além do Início, o escudo ganhou as guias Regras rápidas, NPCs e Cenas. As duas últimas são só do mestre.',
          },
          {
            title: 'Tudo numa página',
            text: 'Em tela larga, as guias NPCs e Cenas cabem inteiras na janela: cada cartão tem seu tamanho e rola por dentro, em vez de esticar a página.',
          },
          {
            title: 'Visual',
            text: 'Os cartões têm um ícone ao lado do título, os avisos de lista vazia aparecem em letra manuscrita e os botões ficaram todos do mesmo tamanho.',
          },
          {
            title: 'Recarregar sem perder o lugar',
            text: 'Ao recarregar a página, o escudo volta na guia em que você estava.',
          },
          {
            title: 'No celular',
            text: 'O escudo foi revisto para telas pequenas: as guias cabem numa linha, os botões têm área de toque de dedo, os campos não aproximam a tela no iPhone e as listas crescem com a página.',
          },
        ],
      },
      {
        title: 'Regras rápidas',
        items: [
          {
            title: 'Consulta na mão',
            text: 'Ação planejada e decisão rápida lado a lado, a escala de dificuldade, golpe de sorte, Fichas de Adversidade e os bônus de cada faixa etária.',
          },
          {
            title: 'Ações conjuntas',
            text: 'O bloco das ações conjuntas abre um menu com a lista completa, com busca.',
          },
          {
            title: 'Graus de sucesso e de falha',
            text: 'O cartão de dificuldade tem um seletor ao lado do título: além da escala, ele mostra o quanto a rolagem deu certo ou errado conforme a diferença para a dificuldade.',
          },
        ],
      },
      {
        title: 'NPCs',
        items: [
          {
            title: 'Gerador de nomes',
            text: 'Sorteia nomes e sobrenomes, com filtro de gênero. Nas opções dá para ligar o nome do meio, escolher as décadas de onde o nome sai (de 1920 a 2010; os mais comuns de cada década aparecem mais) e sortear junto um traço de improviso, como um jeito de falar, uma roupa ou um tique. Clicar no nome copia; o botão de mais, dentro do retângulo do nome, cria um NPC com ele.',
          },
          {
            title: 'Rumores, boatos e ganchos',
            text: 'Uma lista que você escreve. Cada item tem uma situação que troca com um clique (em aberto, ouviram ou desmentido), e o botão Sortear escolhe um que ainda está em aberto.',
          },
          {
            title: 'Lista de NPCs',
            text: 'Os NPCs da mesa ficam agrupados por categoria (professores, adolescentes, policiais, moradores ou a que você criar), com busca por nome, tropo ou anotação e um filtro de categoria.',
          },
          {
            title: 'Ficha do NPC',
            text: 'Cada NPC abre e fecha no próprio lugar e mostra uma ficha enxuta, com as mesmas peças da ficha do jogador: foto (clique para trocar, e um botão copia a imagem para colar onde você quiser), tropo com a lista que já preenche os dados, idade, que define a faixa etária e o bônus dela, os seis dados e as relações com os personagens da mesa, cada uma com até três corações ou caveiras e uma descrição. O lápis liga a edição da ficha inteira; fora dela, clicar num dado rola.',
          },
          {
            title: 'Personagens poderosos e ameaças',
            text: 'Um painel para quem tem poderes ou ameaça a mesa, com nome, um contador de psique opcional e as regras especiais de cada um.',
          },
        ],
      },
      {
        title: 'Cenas',
        items: [
          {
            title: 'Relógio da sessão',
            text: 'Uma marcação grande com o dia, a hora e a cena. Dá para adicionar uma data, escolhida num calendário, que aparece por extenso, como "6 de out. de 1986". Os campos aparecem quando você clica no lápis.',
          },
          {
            title: 'Cenas planejadas',
            text: 'Prepare as cenas antes da sessão: nome, horário, descrição, NPCs (da lista da mesa ou só um nome, que pode ser sorteado) e pistas com nome, descrição e foto. Na hora, o botão de tocar põe a cena no relógio e os cartões no quadro, e um cronômetro mostra há quanto tempo ela começou; o de parar tira o que a cena colocou e mantém o horário. Um visto risca a cena que já aconteceu.',
          },
          {
            title: 'Pistas da cena',
            text: 'Uma pista pode ser um texto ou uma foto, guardada no tamanho original. A foto enviada sem nome entra com o nome do arquivo, fica recolhida como miniatura e tem um botão de copiar, para colar direto na conversa com os jogadores. Cada pista pode ser marcada como descoberta pelos jogadores e arquivada quando a cena acaba.',
          },
          {
            title: 'NPCs da cena',
            text: 'Adicione um NPC só pelo nome (que pode ser sorteado), escolha um da lista da mesa, que já vem com a foto, ou crie o NPC ali mesmo, sem sair da guia.',
          },
          {
            title: 'Jogar na cena',
            text: 'Na guia NPCs, cada NPC e cada rumor tem um alfinete que cria na hora um cartão na cena, sem digitar de novo. O alfinete fica marcado enquanto o cartão estiver lá, e clicar de novo tira.',
          },
          {
            title: 'Notas secretas',
            text: 'Um espaço de anotações do mestre que salva sozinho na mesa e mostra a hora da última gravação.',
          },
          {
            title: 'Horário fácil de digitar',
            text: 'Os campos de hora seguem o formato 00:00, põem os dois-pontos sozinhos e completam o que faltar: digitar 15 vira 15:00.',
          },
        ],
      },
      {
        title: 'Ficha e caderno',
        items: [
          {
            title: 'Caderno sem limite',
            text: 'O caderno da ficha não tem mais limite de páginas. A fileira de botões numerados saiu: para ir a uma página, digite o número dela no indicador e aperte Enter.',
          },
          {
            title: 'Caderno em PDF',
            text: 'O botão Exportar PDF monta o caderno inteiro, com uma capa de caderno escolar preta de manchinhas brancas, o título de cada página e as fontes e cores que você usou, e abre a janela do navegador para salvar como PDF.',
          },
          {
            title: 'Pontos fortes',
            text: 'Os cartões de pontos fortes ficam cada um com a altura do próprio texto, sem cartão curto esticado ao lado de um comprido.',
          },
          {
            title: 'Relação nova à vista',
            text: 'Ao criar uma relação, a lista rola até ela e o nome já fica pronto para digitar.',
          },
          {
            title: 'Recarregar sem perder o lugar',
            text: 'Ao recarregar a página, a ficha volta na guia em que você estava e o caderno na página em que você parou.',
          },
          {
            title: 'Data nos cartões de ficha',
            text: 'A data de atualização dos cartões aparece no formato 20-12-2026.',
          },
        ],
      },
      {
        title: 'Correções',
        items: [
          {
            title: 'Fontes e cores na leitura',
            text: 'O texto do caderno e das anotações, quando aparece só para leitura ou na ficha impressa, perdia a fonte escolhida e algumas cores.',
          },
          {
            title: 'Cartões que piscavam',
            text: 'Com o mouse parado na borda de um cartão do anuário, da lista de mesas ou da página da mesa, o cartão ficava subindo e descendo.',
          },
        ],
      },
    ],
  },
  {
    version: '1.18',
    date: '2026-12-19',
    items: [
      {
        title: 'Escudo do mestre',
        text: 'O mestre ganhou uma página só dele em cada mesa, aberta pelo botão Escudo do mestre. A primeira tela mostra as fichas de todos em cartões compactos, cada um com um atalho para abrir a ficha, e, ao lado, as últimas rolagens da mesa.',
      },
      {
        title: 'Rolagens da mesa',
        text: 'Quando a ficha está vinculada a uma mesa, o mestre vê cada rolagem feita nela: quem rolou, o atributo, o dado e o total. Ficha sem mesa e ficha de convidado continuam sem guardar rolagem nenhuma.',
      },
      {
        title: 'Página da mesa',
        text: 'O resumo de cada ficha (dados, tokens, desvantagens e pontos fortes) saiu da página da mesa e agora fica só no escudo do mestre. Na página da mesa, o mestre vê os cartões como os jogadores veem.',
      },
      {
        title: 'Abrir ficha',
        text: 'Para o mestre, o botão Abrir ficha agora leva direto à ficha inteira do jogador, a mesma tela que o jogador usa, já pronta para editar e rolar. A página de leitura que ficava no meio do caminho saiu.',
      },
      {
        title: 'Site mais largo',
        text: 'A barra do topo, o anuário, a lista de mesas e a página da mesa ganharam a mesma largura da ficha, com até quatro cartões por linha.',
      },
    ],
  },
  {
    version: '1.17',
    date: '2026-12-19',
    items: [
      {
        title: 'Rolagem de dados',
        text: 'Acima dos dados da ficha há um botão com dois modos. Em Edição, clicar num dado troca o dado, como antes. Em Rolagem, clicar rola: o resultado aparece num cartão à direita, com o dado, o que saiu e o total já com o bônus do atributo. Cada cartão tem um X para fechar, e os três últimos ficam à vista.',
      },
      {
        title: 'Dado que explode',
        text: 'Quando sai o valor máximo, o dado explode: rola de novo sozinho e soma, quantas vezes sair o máximo. O cartão mostra a conta inteira.',
      },
      {
        text: 'A ficha com os seis dados escolhidos já abre em Rolagem. Em Edição, os dados ficam tremendo de leve para mostrar que o clique troca o dado. As rolagens não ficam guardadas.',
      },
    ],
  },
  {
    version: '1.16',
    date: '2026-12-10',
    items: [
      {
        title: 'Tela de apresentação',
        text: 'Quem chega sem estar logado vê primeiro uma página de apresentação, com uma ficha de exemplo, as telas do site por dentro e peças da ficha para clicar. O login continua no botão Entrar.',
      },
      {
        title: 'Ficha de convidado',
        text: 'Dá para testar a ficha completa sem conta. Nada fica guardado: ao fechar ou recarregar a página, a ficha some. Para levar a ficha, baixe o JSON e use Importar JSON no anuário depois de criar a conta.',
      },
    ],
  },
  {
    version: '1.15',
    date: '2026-12-06',
    items: [
      {
        title: 'Relações no celular',
        text: 'Cartão de relação reorganizado no celular: botões de coração e caveira quadrados, etiquetas de parentesco que cabem na tela e cartão recolhido com o nome, a etiqueta e os corações alinhados.',
      },
      {
        title: 'Bicicleta',
        text: 'O cartão da bicicleta pode ser recolhido, deixando à vista só o título e a marcação de danificada.',
      },
      {
        title: 'Mochila',
        text: 'Do Bolso Rápido até a busca, o topo da mochila fica fixo enquanto a lista rola; no celular, o Bolso Rápido vira uma fileira que desliza para o lado. A quantidade de cada item fica à direita, ao lado da estrela.',
      },
      {
        title: 'Notas de atualização',
        text: 'Página nova com a versão atual e o que mudou em cada versão.',
      },
      {
        title: 'Menu do topo',
        text: 'Anuário e Mesas ganharam ícones na barra do topo; Alterar senha, Notas de atualização, Relatar um bug e Sair ficam juntos no menu da barra, no computador e no celular.',
      },
    ],
  },
  {
    version: '1.14',
    date: '2026-12-06',
    items: [
      {
        title: 'Pontos fortes',
        text: 'O contador virou "n/2" e conta só os escolhidos pelo jogador. O ponto forte que vem com a idade não entra na conta e mostra a etiqueta da faixa (Criança, Adolescente ou Adulto). Se o jogador já tinha escolhido à mão o mesmo ponto forte, ele vira o da idade em vez de entrar duas vezes.',
      },
      {
        text: 'A etiqueta da idade tem o estilo do selo do bônus (verde tracejado, com cadeado) e o ponto forte da idade não pode ser apagado: ele sai sozinho quando a faixa muda. Passando de 2 escolhidos, aparece um alerta ao lado do contador, com uma tremida curta.',
      },
      {
        title: 'Nome do personagem',
        text: 'Sempre com as iniciais maiúsculas ("eTHAN mILLER" vira "Ethan Miller"), nome e sobrenome. "da", "de", "do", "das" e "dos" ficam minúsculos no meio do nome.',
      },
      {
        title: 'Mochila',
        text: 'O campo de quantidade aceita digitar o número de uma vez (antes perdia o foco depois do primeiro dígito).',
      },
      {
        title: 'Relações',
        text: 'Na leitura da ficha e no PDF, corações e caveiras passaram a ser os mesmos ícones da tela de edição (o caractere de caveira ficava ilegível).',
      },
    ],
  },
  {
    version: '1.13',
    date: '2026-12-05',
    items: [
      {
        title: 'Mochila no padrão das relações',
        text: 'Busca, cartões que recolhem, ordem por arrasto e de A a Z ou Z a A, estrela de favorito com botão que leva os favoritos para o topo.',
      },
      {
        title: 'Carteira',
        text: 'Campo de dinheiro em dólares, sempre visível no alto da mochila.',
      },
      {
        title: 'Relações',
        text: 'Ordenar de Z a A e por mais ou menos amado, mais ou menos odiado. Saíram "Escolher da mesa" e "Desfazer vínculo": os personagens da mesa já aparecem como cartões, e esses cartões não podem ser apagados.',
      },
      {
        title: 'Celular',
        text: 'Layout revisado (barra do topo, ficha com a foto em cima em qualquer aparelho, botões maiores para o toque) e arrastar com o dedo.',
      },
      {
        title: 'Mesa',
        text: 'Quem não tem ficha cria uma direto em "Vincular ficha".',
      },
      {
        title: 'Ficha',
        text: '"Salvar e sair" no aviso de alterações não salvas; menu de pontos fortes em duas colunas; "Perguntas do Tropo" sem contador.',
      },
    ],
  },
  {
    version: '1.12',
    date: '2026-12-05',
    items: [
      {
        title: 'Relações',
        text: 'Cartões que recolhem e abrem (um a um ou todos), etiqueta de parentesco (Mãe, Pai, Irmão, Irmã ou personalizada), busca, ordem por setas e por arrasto, ordenação de A a Z, limite de 50 relações.',
      },
      {
        title: 'Desvantagens',
        text: '"Criar a minha" virou o último cartão da lista.',
      },
    ],
  },
  {
    version: '1.11',
    date: '2026-12-05',
    items: [
      {
        title: 'Ferimentos viraram Desvantagens',
        text: 'Com uma lista de opções comuns para escolher ou criar a sua.',
      },
      {
        text: 'Retrato quadrado; barra da ficha sem o número da versão; botão para voltar à mesa a partir da ficha.',
      },
      {
        title: 'Relato de bug',
        text: 'Botão do inseto na barra do topo; os relatos chegam ao painel do administrador.',
      },
      {
        text: 'Login sem o brilho.',
      },
    ],
  },
  {
    version: '1.10',
    date: '2026-12-05',
    items: [
      {
        title: 'Mestre',
        text: 'Vê o caderno e edita as fichas da mesa dele.',
      },
      {
        text: 'As relações da mesa aparecem na leitura mesmo sem coração marcado.',
      },
      {
        text: 'Criança pode marcar intimidade "em cena" e "fora de cena" no consentimento.',
      },
      {
        text: 'Em janela larga e baixa, o painel de abas da ficha rola por dentro.',
      },
    ],
  },
  {
    version: '1.9',
    date: '2026-12-05',
    items: [
      {
        title: 'Cadastro por código de convite',
        text: 'Com o site aberto ou fechado pelo painel do administrador.',
      },
      {
        text: 'Troca automática de http para https; o mestre sem ficha não ganha cartão na mesa.',
      },
    ],
  },
  {
    version: '1.8',
    date: '2026-12-05',
    items: [
      {
        title: 'Painel do administrador',
        text: 'Redefinir senha de uma conta (com troca obrigatória no próximo acesso) e excluir conta.',
      },
      {
        text: 'Qualquer jogador pode trocar a própria senha.',
      },
    ],
  },
  {
    version: '1.7',
    date: '2026-12-05',
    items: [
      {
        title: 'Linhas e véus da mesa',
        text: 'Texto escrito pelo mestre e lido por todos os membros.',
      },
      {
        text: 'O dono abre a própria ficha pelo cartão da mesa; logo do login com onda nas letras.',
      },
      {
        title: 'Site publicado',
        text: 'Aplicação disponível online para toda a mesa.',
      },
    ],
  },
  {
    version: '1.6',
    date: '2026-12-05',
    items: [
      {
        title: 'Mesas',
        text: 'O mestre cria a mesa e passa um código; os jogadores entram e vinculam uma ficha.',
      },
      {
        text: 'O mestre abre a ficha dos jogadores em leitura; a relação pode apontar para um personagem da mesa; selo da mesa na ficha.',
      },
      {
        text: 'As relações puxam sozinhas os personagens da mesa.',
      },
    ],
  },
  {
    version: '1.5',
    date: '2026-12-05',
    items: [
      {
        title: 'Ferimentos',
        text: 'Com penalidade em atributo.',
      },
      {
        text: 'Bicicleta na aba Detalhes; login lado a lado; barra do topo em pílula.',
      },
      {
        text: 'Recorte do retrato com zoom e giro.',
      },
    ],
  },
  {
    version: '1.4',
    date: '2026-12-04',
    items: [
      {
        text: 'Token do farol, idade numérica com faixa automática, caveira e "Desconhecido" nas relações, caderno com paleta de cores.',
      },
      {
        text: 'Identidade "Kids on Sheets": logo, d20 como ícone da aba e fundo novo; três tokens iniciais.',
      },
    ],
  },
  {
    version: '1.3',
    date: '2026-12-04',
    items: [
      {
        text: 'Primeira versão: ficha completa (atributos com dados, tokens, pontos fortes, bicicleta, mochila, relações, retrato e caderno) e login.',
      },
    ],
  },
]

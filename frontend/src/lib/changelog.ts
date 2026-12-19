export interface ChangelogItem {
  title?: string
  text: string
}

export interface ChangelogEntry {
  version: string
  date: string
  items: ChangelogItem[]
}

export const CHANGELOG: ChangelogEntry[] = [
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

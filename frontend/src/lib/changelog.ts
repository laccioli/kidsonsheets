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
    version: '1.30',
    date: '2026-12-25',
    sections: [
      {
        title: 'Quadro de investigação',
        items: [
          {
            title: 'Na página da mesa',
            text: 'Toda mesa ganhou um quadro de investigação, aberto na página da mesa pelo botão "Quadro de investigação", ciano e com um alfinete. Mestre e jogadores mexem no mesmo quadro, e o que um faz aparece para os outros sem recarregar. Em mesa arquivada, dá só para olhar.',
          },
          {
            title: 'Visual',
            text: 'As peças têm o traço de quadrinho do site, com cor chapada, contorno escuro e sombra dura. O fundo é liso, cor de cortiça no modo claro e roxo no escuro. O botão de tema do site agora também fica na barra do quadro, ao lado do zoom.',
          },
        ],
      },
      {
        title: 'Ao vivo',
        items: [
          {
            title: 'Ponteiros ao vivo',
            text: 'Você vê o ponteiro de quem mais está no quadro, cada um numa cor, com o nome do personagem embaixo (ou o nome de usuário, sem ficha na mesa). No celular, ele aparece onde o dedo toca. Peças e linhas criadas, editadas ou apagadas aparecem logo em seguida; uma peça arrastada muda de lugar quando a pessoa solta.',
          },
          {
            title: 'Quem está mexendo',
            text: 'A peça que alguém seleciona, arrasta, redimensiona ou escreve ganha um contorno na cor da pessoa, com o nome no canto de cima e um lápis se ela estiver escrevendo. É só um aviso: a peça não fica travada.',
          },
        ],
      },
      {
        title: 'Peças',
        items: [
          {
            title: 'O que dá para prender',
            text: 'Nota em post-it de cinco cores, foto e texto em etiqueta. As peças podem ser arrastadas, redimensionadas, inclinadas, editadas e excluídas.',
          },
          {
            title: 'Escrever direto na peça',
            text: 'O texto é digitado na própria nota, na etiqueta e na legenda da foto. No computador, dê dois cliques na peça ou aperte Enter. No celular, dê dois toques ou use o botão "Editar". Esc ou um clique fora terminam.',
          },
          {
            title: 'Letra da peça',
            text: 'Nota, texto e legenda começam na fonte Simples. O botão "A", na barra da peça, troca entre Simples, Pincel, Caneta, Jornal, Máquina e Cartaz e liga negrito, itálico e sublinhado, no texto todo. A fonte escolhida vale para as próximas peças que você criar, e o nome do autor não muda.',
          },
          {
            title: 'Tamanho das peças',
            text: 'A alça de uma peça aumenta ou diminui a peça inteira, com a letra junto. Com várias selecionadas, a alça da moldura muda todas de uma vez, na mesma proporção.',
          },
          {
            title: 'Autor da nota',
            text: 'O botão "Autor", na barra da nota, mostra ou esconde no canto de baixo o nome de quem a criou: o do personagem naquela mesa ou, sem ficha na mesa, o nome de usuário. A nota nova segue a sua última escolha.',
          },
          {
            title: 'Colar e arrastar para dentro',
            text: 'Ctrl+V com uma imagem copiada cria uma foto, e com um texto copiado cria uma nota. Imagens arrastadas do computador para o quadro viram fotos onde forem soltas, até 6 por vez.',
          },
          {
            title: 'Selecionar várias peças',
            text: 'No computador, arraste o fundo para desenhar um retângulo de seleção, ou use Shift + clique para pôr ou tirar uma peça. No celular, segure o dedo parado no fundo para abrir o retângulo. As selecionadas se movem juntas e podem ser excluídas de uma vez.',
          },
          {
            title: 'Duplicar peças',
            text: 'Ctrl+D copia as peças selecionadas, inclusive fotos, com texto, cor, tamanho, inclinação e letra. A cópia já fica selecionada, um pouco ao lado, e as linhas não vão junto.',
          },
        ],
      },
      {
        title: 'Fotos',
        items: [
          {
            title: 'Moldura da foto',
            text: 'Ao selecionar uma foto, você escolhe a moldura: "Polaroid", com a faixa da legenda, ou "Moldura branca", com margem igual nos quatro lados e sem legenda. A legenda fica guardada e volta se você trocar para Polaroid.',
          },
          {
            title: 'Recortar',
            text: 'O botão "Recortar" abre a foto inteira com um retângulo, que você arrasta e redimensiona para escolher o que aparece. Ajuda com foto muito larga ou muito alta, porque é você quem decide o corte.',
          },
          {
            title: 'Foto inteira',
            text: 'O botão "Foto inteira" mostra a imagem toda, sem corte. A original não é alterada, então dá para refazer o recorte quando quiser.',
          },
        ],
      },
      {
        title: 'Linhas',
        items: [
          {
            title: 'Barbante vermelho',
            text: 'Com o botão "Conectar" da barra ligado, clique em qualquer ponto de uma peça e depois em qualquer ponto de outra, ou arraste de uma até a outra, e a linha é criada. A peça que vai receber a linha fica destacada, e o botão continua ligado para fazer várias em seguida. Esc ou um clique no fundo cancela. A linha pende e balança quando uma das peças é movida, pode levar uma etiqueta pequena, e dá para cortar.',
          },
        ],
      },
      {
        title: 'Mover pelo quadro',
        items: [
          {
            title: 'Mover e dar zoom',
            text: 'No celular, um dedo arrasta e dois dedos dão zoom. No computador, para mover o quadro, segure a barra de espaço (aparece a mãozinha) ou use o botão do meio do mouse, e o zoom é na roda. O botão "Enquadrar tudo" mostra o quadro inteiro. Com o botão "Mão", o primeiro da barra de baixo, arrastar de qualquer lugar move o quadro sem mexer nas peças, o que ajuda no celular. O botão ganha cor quando ligado, e também enquanto você segura a barra de espaço.',
          },
          {
            title: 'Atalhos de teclado',
            text: 'No computador, N cria uma nota, T um texto, F uma foto, C liga o "Conectar", H a "Mão" (V volta ao ponteiro) e Ctrl+D duplica, entre outros. O botão "i", ao lado do zoom, mostra a lista completa.',
          },
        ],
      },
      {
        title: 'Rolagens para a mesa toda',
        items: [
          {
            title: 'Últimas rolagens',
            text: 'A página da mesa ganhou o painel "Últimas rolagens", o mesmo do escudo do mestre. Todo jogador vê as dez rolagens mais novas da mesa, de qualquer ficha.',
          },
          {
            title: 'Na hora',
            text: 'As rolagens aparecem assim que acontecem, sem recarregar a página.',
          },
          {
            title: 'Onde fica',
            text: 'O painel fica ao lado dos cartões dos jogadores. Em tela estreita, fica acima deles.',
          },
          {
            title: 'Rolagens na hora no escudo',
            text: 'A rolagem de dado de um jogador aparece no escudo do mestre assim que ele rola. Antes o escudo só consultava a cada 4 segundos.',
          },
        ],
      },
      {
        title: 'Correção ao salvar',
        items: [
          {
            title: 'Digitando enquanto salva',
            text: 'Se você continuava escrevendo enquanto a ficha era salva, esse trecho podia se perder. Agora ele continua lá, marcado como alteração não salva.',
          },
        ],
      },
      {
        title: 'Site mais fluido',
        items: [
          {
            title: 'Abre mais rápido',
            text: 'Da segunda visita em diante, o site abre mais rápido, porque o navegador passa a guardar os arquivos.',
          },
          {
            title: 'Ficha mais leve',
            text: 'Digitar na ficha ficou mais leve, e a ficha aberta pelo mestre carrega mais rápido.',
          },
          {
            title: 'Mesa e escudo',
            text: 'A tela do mestre e a página da mesa deixam de se redesenhar quando nada mudou. O visual continua igual.',
          },
        ],
      },
      {
        title: 'Relatar um bug',
        items: [
          {
            title: 'Em qual tela',
            text: '"Relatar um bug", no menu do topo, agora pergunta em qual tela o problema aconteceu. A lista tem Anuário, Ficha, Mesas, Página da mesa, Escudo do mestre, Quadro de investigação, Ficha aberta pelo mestre, Ficha de convidado, Notas de atualização, Trocar senha, Entrar e "Outra tela ou não sei".',
          },
          {
            title: 'Já vem marcada',
            text: 'A lista vem marcada na tela em que você está. Se for relatar depois, já em outra tela, é só trocar.',
          },
        ],
      },
      {
        title: 'Notas de atualização',
        items: [
          {
            title: 'Aviso de novidade',
            text: 'Quando sai uma atualização, aparece um ponto amarelo no botão do menu, no topo, e a palavra "Novo" ao lado de "Notas de atualização".',
          },
          {
            title: 'Some quando você lê',
            text: 'É só abrir a página que o aviso some. Em outro aparelho, ele aparece de novo até você abrir a página lá.',
          },
        ],
      },
    ],
  },
  {
    version: '1.28',
    date: '2026-12-22',
    sections: [
      {
        title: 'Modo escuro',
        items: [
          {
            title: 'Chave no topo',
            text: 'A barra do topo ganhou uma chave com um sol que vira uma lua dormindo. A escolha fica guardada no navegador.',
          },
          {
            title: 'Papel no escuro',
            text: 'O papel das fichas, das mesas, do escudo e do caderno fica cor de ameixa, com estrelas no fundo.',
          },
          {
            title: 'Caderno e impressão',
            text: 'No caderno, as cores de texto que você escolheu continuam legíveis. A impressão sai sempre clara.',
          },
          {
            title: 'No celular',
            text: 'A chave fica no menu.',
          },
        ],
      },
      {
        title: 'Escudo do mestre',
        items: [
          {
            title: 'Expandir e recolher',
            text: 'Cenas planejadas, notas secretas, pistas, NPCs da cena, rumores e ameaças ganharam um botão que expande o cartão. Clicar de novo volta ao tamanho normal.',
          },
          {
            title: 'Cartões em pilha',
            text: 'Em tela larga, o cartão expandido cresce do próprio lugar e cobre os vizinhos, que ficam atrás como numa pilha.',
          },
          {
            title: 'Marca-páginas',
            text: 'No topo da pilha aparecem marca-páginas coloridos para trocar de cartão sem recolher.',
          },
          {
            title: 'Cenas planejadas por inteiro',
            text: 'Com o cartão expandido, a descrição e os nomes das pistas aparecem inteiros.',
          },
          {
            title: 'Gerador de nomes',
            text: 'Ele entra na pilha pelos marca-páginas e mostra o botão de recolher quando está na frente. A barra de rolagem também não encosta mais no "Gerar" nem nos nomes.',
          },
        ],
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

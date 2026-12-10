import type { SheetData } from '../../types/sheet'
import portraitUrl from './noah-portrait.webp'

/** Retrato da ficha de exemplo (arquivo do proprio site). */
export const NOAH_PORTRAIT_URL: string = portraitUrl

/** Ficha de exemplo da apresentacao, com dados inventados: so o que a pagina mostra (identidade, atributos, tokens, bicicleta, mochila e duas relacoes). */
export const NOAH_SHEET = {
  "schema_version": 1,
  "identity": {
    "name": "Noah Miller",
    "age": 17,
    "age_group": "teen",
    "age_bonus_group": "teen",
    "archetype": "Esquisitão dos Computadores",
    "pronouns": ""
  },
  "attributes": {
    "brains": {
      "die": "d12",
      "bonus": 0
    },
    "brawn": {
      "die": "d6",
      "bonus": 1
    },
    "fight": {
      "die": "d4",
      "bonus": 1
    },
    "flight": {
      "die": "d20",
      "bonus": 0
    },
    "charm": {
      "die": "d10",
      "bonus": 0
    },
    "grit": {
      "die": "d8",
      "bonus": 0
    }
  },
  "tokens": [
    true,
    true,
    true,
    false,
    false
  ],
  "strengths": [],
  "injuries": [],
  "bike": {
    "color": "Cinza",
    "color_effect": "Racional: Se você conhece a área, não pode se perder nela.",
    "upgrade": "Luzes de Dínamo",
    "upgrade_effect": "Ciclista Brilhante: Você ganha +1 em testes feitos à noite.",
    "description": "",
    "damaged": false,
    "damage_notes": ""
  },
  "details": {
    "fears": "",
    "flaws": "",
    "talents": "",
    "description": "",
    "history": "",
    "questions": []
  },
  "backpack": [
    {
      "id": "f325859d-aa36-41a4-89b6-aa3f7ff3e2a8",
      "name": "Walkie-talkie",
      "quantity": 1,
      "notes": "",
      "favorite": false
    },
    {
      "id": "f60a99f1-cf25-44a0-b77b-9f7d4d1d6423",
      "name": "Chiclete",
      "quantity": 3,
      "notes": "",
      "favorite": true
    },
    {
      "id": "8a810106-72af-4e2d-a07d-9bdd8dfc008f",
      "name": "Barra de chocolate",
      "quantity": 1,
      "notes": "",
      "favorite": false
    },
    {
      "id": "717374f3-811c-4272-9208-ae99eab1b528",
      "name": "Relógio",
      "quantity": 1,
      "notes": "",
      "favorite": false
    },
    {
      "id": "d71e5974-c576-441a-bc39-c54c56fbda79",
      "name": "Fita cassete",
      "quantity": 2,
      "notes": "",
      "favorite": false
    }
  ],
  "money": 12,
  "relationships": [
    {
      "id": "50cf1726-002b-488c-8095-040af33ba283",
      "target_sheet_id": null,
      "name": "Dana Whitaker",
      "description": "Vizinha de porta desde os seis anos.",
      "hearts": 4,
      "icon": "heart",
      "kind": null,
      "question": "",
      "answer": "",
      "tag": "Amiga"
    },
    {
      "id": "5b454e3e-b2d8-48ab-9c4a-9ec2add363b4",
      "target_sheet_id": null,
      "name": "Tyler Voss",
      "description": "Tomou o recorde dele no fliperama.",
      "hearts": 3,
      "icon": "skull",
      "kind": null,
      "question": "",
      "answer": "",
      "tag": "Rival"
    }
  ],
  "notebook": {
    "pages": []
  },
  "consent": {
    "intimacy": [],
    "lines": [],
    "veils": [],
    "notes": ""
  }
} as unknown as SheetData

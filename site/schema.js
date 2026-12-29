export const schema = {
  type: {
    label: "Тип",
    values: {
      Студия: ["студию", "студии"],
      Однушка: [
        "однушку",
        "однокомнатная",
        "однокомнатную",
        "однокомнатные",
        "одна комната",
      ],
      Двушка: [
        "двушку",
        "двушки",
        "двухкомнатная",
        "двухкомнатную",
        "двухкомнатные",
        "две комнаты",
        "2 комнаты",
      ],
      Трёшка: [
        "трешку",
        "трехкомнатная",
        "трехкомнатную",
        "трехкомнатные",
        "три комнаты",
      ],
    },
  },
  district: {
    label: "Район",
    values: {
      Центр: ["центре", "центральный"],
      Север: ["севере", "северный"],
      Юг: ["юге", "южный"],
    },
  },
  price: {
    label: "Цена",
    parse(phrase) {
      const match = phrase.match(
        /(?:^| )(до|от) (\d+(?:[.,]\d+)?|одного|двух|трех|четырех|пяти|шести|семи|восьми|девяти|десяти) (?:млн|миллион(?:а|ов)?)(?= |$)/,
      );
      if (!match) return;
      const words = [
        "",
        "одного",
        "двух",
        "трех",
        "четырех",
        "пяти",
        "шести",
        "семи",
        "восьми",
        "девяти",
        "десяти",
      ];
      const amount =
        (Number(match[2].replace(",", ".")) || words.indexOf(match[2])) * 1e6;
      return {
        match: match[0],
        value:
          match[1] === "до" ? [0, amount] : [amount, Number.MAX_SAFE_INTEGER],
      };
    },
  },
};
export const ignore = [
  "покажи",
  "найди",
  "мне",
  "нужна",
  "нужны",
  "квартира",
  "квартиру",
  "квартиры",
  "квартир",
  "и",
  "в",
  "на",
  "по",
  "цене",
  "рублей",
];

export const english = {
  type: {
    label: "Type",
    values: {
      Studio: ["studios"],
      "One bedroom": [
        "one bedrooms",
        "1 bedroom",
        "one bed",
        "one bedroom apartments",
      ],
      "Two bedrooms": [
        "two bedroom",
        "2 bedrooms",
        "2 bedroom",
        "two beds",
        "two bed",
      ],
      "Three bedrooms": [
        "three bedroom",
        "3 bedrooms",
        "3 bedroom",
        "three beds",
      ],
    },
  },
  district: {
    label: "Neighborhood",
    values: {
      Downtown: ["center", "centre"],
      North: ["north side"],
      South: ["south side"],
    },
  },
  price: {
    label: "Rent",
    parse(phrase) {
      const match = phrase.match(
        /(?:^| )(under|below|up to|over|from|above) (\d+(?:,\d{3})?|two thousand|three thousand|one thousand)(?= |$)/,
      );
      if (!match) return;
      const number =
        { "one thousand": 1000, "two thousand": 2000, "three thousand": 3000 }[
          match[2]
        ] ?? Number(match[2].replace(",", ""));
      return {
        match: match[0],
        value: ["under", "below", "up to"].includes(match[1])
          ? [0, number]
          : [number, Number.MAX_SAFE_INTEGER],
      };
    },
  },
};

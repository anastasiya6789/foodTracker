// Public Lenta search, Moscow city centre, 23 Dec 2026. Seven day TTL.
const initialPrices = {
  "Москва": {
    "lenta": {
      "curd": [
        {
          "pack": 180,
          "price": 64.99,
          "name": "Творог КНЯГИНИНО 5%, без змж, 180г",
          "url": "https://lenta.com/product/tvorog-5-floupak-bez-zmzh-rossiya-180g-699261/",
          "stock": 18,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 280,
          "price": 129.99,
          "name": "Творог рассыпчатый ЭКОМИЛК натуральный 5%, без змж, 280г",
          "url": "https://lenta.com/product/tvorog-naturalnyjj-rassypchatyjj-5-bez-zmzh-rossiya-280g-898522/",
          "stock": 21,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 200,
          "price": 109.99,
          "name": "Творог ПРОСТОКВАШИНО 5%, без змж, 200г",
          "url": "https://lenta.com/product/tvorog-5-bez-zmzh-rossiya-200g-579608/",
          "stock": 24,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "flour": [
        {
          "pack": 2000,
          "price": 79.99,
          "name": "Мука пшеничная ЛЕНТА высший сорт, 2кг",
          "url": "https://lenta.com/product/muka-pshenichnaya-vs-rossiya-2kg-49705/",
          "stock": 5,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 500,
          "price": 39.99,
          "name": "Мука пшеничная ЛЕНТА хлебопекарная, высший сорт, 500г",
          "url": "https://lenta.com/product/muka-pshenichnaya-hlebopekarnaya-vs-rossiya-500-g-911277/",
          "stock": 7,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 1000,
          "price": 79.99,
          "name": "Мука пшеничная MAKFA хлебопекарная высший сорт, 1кг",
          "url": "https://lenta.com/product/muka-vs-rossiya-1kg-73012/",
          "stock": 28,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "egg": [
        {
          "pack": 500,
          "price": 74.99,
          "name": "Яйцо куриное 365 ДНЕЙ С2, 10шт",
          "url": "https://lenta.com/product/yajjco-kurinoe-s2-rossiya-10sht-443404/",
          "stock": 3,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "sour": [
        {
          "pack": 300,
          "price": 94.99,
          "name": "Сметана ПРОСТОКВАШИНО 15%, без змж, 300г",
          "url": "https://lenta.com/product/smetana-15-bez-zmzh-rossiya-300g-578977/",
          "stock": 22,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 180,
          "price": 69.99,
          "name": "Сметана ПРОСТОКВАШИНО 15%, без змж, 180г",
          "url": "https://lenta.com/product/smetana-15-st-bez-zmzh-rossiya-180g-130188/",
          "stock": 12,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "berries": [
        {
          "pack": 300,
          "price": 269.99,
          "name": "Малина быстрозамороженная PREMIUM CLUB, 300г",
          "url": "https://lenta.com/product/malina-bystrozamorozhennaya-rossiya-300g-770465/",
          "stock": 2,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "oil": [
        {
          "pack": 800,
          "price": 94.99,
          "name": "Масло подсолнечное 365 ДНЕЙ рафинированное дезодорированное, 800мл",
          "url": "https://lenta.com/product/maslo-podsolnechnoe-rafinirovannoe-dezodorirovannoe-rossiya-800ml-698517/",
          "stock": 27,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 1000,
          "price": 129.99,
          "name": "Масло подсолнечное БЛАГО рафинированное дезодорированное первый сорт, 1л",
          "url": "https://lenta.com/product/maslo-podsolnechnoe-raf-dezodor-1-sort-rossiya-1000ml-70873/",
          "stock": 11,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 1800,
          "price": 269.99,
          "name": "Масло подсолнечное СЛОБОДА рафинированное высший сорт, 1800мл",
          "url": "https://lenta.com/product/maslo-podsolnechnoe-rafinir-vysshijj-sort-rossiya-1800ml-97163/",
          "stock": 6,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 2700,
          "price": 419.99,
          "name": "Масло подсолнечное СЛОБОДА рафинированное дезодорированное вымороженное высший сорт, 2.7л",
          "url": "https://lenta.com/product/maslo-podsolnechnoe-rafin-dezodor-vymorozhennoe-vs-rossiya-27l-358121/",
          "stock": 6,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 250,
          "price": 59.99,
          "name": "Масло подсолнечное ЖЕМЧУЖИНА ПОВОЛЖЬЯ рафинированное, 250мл",
          "url": "https://lenta.com/product/maslo-podsolnechnoe-rafinirovannoe-rossiya-250ml-734993/",
          "stock": 23,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "chicken": [
        {
          "pack": 450,
          "price": 299.99,
          "name": "Филе куриное ПЕТЕЛИНКА малое, 450г",
          "url": "https://lenta.com/product/file-kurinoe-maloe-rossiya-450g-549448/",
          "stock": 3,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "buck": [
        {
          "pack": 1000,
          "price": 42.99,
          "name": "Крупа гречневая 365 ДНЕЙ 1-й сорт, 1кг",
          "url": "https://lenta.com/product/krupa-grechnevaya-1s-rossiya-1000g-705656/",
          "stock": 38,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 900,
          "price": 99.99,
          "name": "Крупа гречневая АГРО-АЛЬЯНС Экстра Элитная высший сорт, 900г",
          "url": "https://lenta.com/product/krupa-grechnevaya-ekstra-elitnaya-vs-rossiya-900g-41254/",
          "stock": 25,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 500,
          "price": 59.99,
          "name": "Гречка TAMASHAE MIADI Фермерская, 500г",
          "url": "https://lenta.com/product/grechka-fermerskaya-rossiya-500g-439/",
          "stock": 17,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "cucumber": [
        {
          "pack": 420,
          "price": 249.99,
          "name": "Огурцы ПРЕМИУМ БОТАНИКА гладкие, 420г",
          "url": "https://lenta.com/product/ogurcy-gladkie-rossiya-420g-735533/",
          "stock": 19,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 450,
          "price": 279.99,
          "name": "Огурцы короткоплодные колючие ЛЕНТА FRESH, 450г",
          "url": "https://lenta.com/product/ogurcy-korotkoplodnye-kolyuchie-rossiya-450g-520053/",
          "stock": 7,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "oats": [
        {
          "pack": 400,
          "price": 17.99,
          "name": "Хлопья 365 ДНЕЙ Геркулес, 400г",
          "url": "https://lenta.com/product/hlopya-gerkules-rossiya-400g-339042/",
          "stock": 18,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 500,
          "price": 54.99,
          "name": "Хлопья овсяные ЛЕНТА Экстра, 500г",
          "url": "https://lenta.com/product/hlopya-ovsyanye-ekstra-rossiya-500g-709949/",
          "stock": 46,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 1000,
          "price": 149.99,
          "name": "Хлопья овсяные КЛИНСКИЕ Экстра №2, 1кг",
          "url": "https://lenta.com/product/hlopya-ovsyanye-ekstra-2-rossiya-1000g-478143/",
          "stock": 3,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 800,
          "price": 144.99,
          "name": "Хлопья овсяные ЯСНО СОЛНЫШКО №2, 800г",
          "url": "https://lenta.com/product/hlopya-ovsyanye-n2-rossiya-800g-32248/",
          "stock": 8,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 700,
          "price": 129.99,
          "name": "Хлопья овсяные ГЕРКУЛЕС Традиционный, 700г",
          "url": "https://lenta.com/product/hlopya-ovsyanye-tradicionnyjj-rossiya-700g-7349/",
          "stock": 12,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 650,
          "price": 144.99,
          "name": "Хлопья овсяные ЯСНО СОЛНЫШКО №3, 650г",
          "url": "https://lenta.com/product/hlopya-ovsyanye-3-rossiya-650g-553489/",
          "stock": 10,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "nuts": [
        {
          "pack": 60,
          "price": 79.99,
          "name": "Орех грецкий очищенный, 60г",
          "url": "https://lenta.com/product/oreh-greckijj-ochishchennyjj-60g-640263/",
          "stock": 43,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "honey": [
        {
          "pack": 500,
          "price": 179.99,
          "name": "Мед натуральный цветочный Майский, 500г",
          "url": "https://lenta.com/product/med-naturalnyjj-cvetochnyjj-majjskijj-rossiya-500g-916745/",
          "stock": 27,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "milk": [
        {
          "pack": 925,
          "price": 69.99,
          "name": "Молоко ультрапастеризованное 365 ДНЕЙ 2,5%, без змж, 925мл",
          "url": "https://lenta.com/product/moloko-upast-25-bez-zmzh-rossiya-925ml-671053/",
          "stock": 3,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 950,
          "price": 99.99,
          "name": "Молоко ультрапастеризованное СЕЛО ЗЕЛЕНОЕ 2,5%, без змж, 950мл",
          "url": "https://lenta.com/product/moloko-upast-25--bez-zmzh-rossiya-950ml-445792/",
          "stock": 28,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 930,
          "price": 99.99,
          "name": "Молоко пастеризованное ПРОСТОКВАШИНО 2,5%, без змж, 930мл",
          "url": "https://lenta.com/product/moloko-past-pitevoe-25-pet-bez-zmzh-rossiya-930ml-80424/",
          "stock": 17,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 1000,
          "price": 109.99,
          "name": "Молоко ультрапастеризованное ЭКОНИВА 2,5%, без змж, 1000мл",
          "url": "https://lenta.com/product/moloko-upaster-25-bez-zmzh-rossiya-1000ml-512835/",
          "stock": 20,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "pasta": [
        {
          "pack": 450,
          "price": 69.99,
          "name": "Макароны цельнозерновые PORTO PIATTI Penne Rigate Перья, 450г",
          "url": "https://lenta.com/product/makarony-celnozernovye-penne-rigate-perya-rossiya-450g-688850/",
          "stock": 21,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "cheese": [
        {
          "pack": 150,
          "price": 129.99,
          "name": "Сыр 365 ДНЕЙ Российский 45%, без змж, 150г",
          "url": "https://lenta.com/product/syr-rossijjskijj-45fas-bez-zmzh-rossiya-150g-713133/",
          "stock": 11,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "feta": [
        {
          "pack": 200,
          "price": 154.99,
          "name": "Сыр HOCHLAND Фетакса без рассола 45%, без змж, 200г",
          "url": "https://lenta.com/product/syr-plavlenyjj-fetaksa-bez-zmzh-rossiya-200g-499611/",
          "stock": 9,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "chickpeas": [
        {
          "pack": 450,
          "price": 69.99,
          "name": "Нут ЛЕНТА, 450г",
          "url": "https://lenta.com/product/nut-rossiya-450g-552023/",
          "stock": 19,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "bread": [
        {
          "pack": 290,
          "price": 59.99,
          "name": "Хлеб пшеничный, 290г",
          "url": "https://lenta.com/product/hleb-pshenichnyjj-rossiya-290g-866194/",
          "stock": 50,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 400,
          "price": 84.99,
          "name": "Батон ЧЕРЕМУШКИ Нарезной, 400г",
          "url": "https://lenta.com/product/baton-nareznojj-nar-rossiya-400g-434690/",
          "stock": 12,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 515,
          "price": 119.99,
          "name": "Хлеб пшеничный HARRY'S American sandwich с отрубями, 515г",
          "url": "https://lenta.com/product/hleb-american-sandwich-pshenichnyjj-s-otrubyami-rossiya-515g-83078/",
          "stock": 13,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "beef": [
        {
          "pack": 400,
          "price": 299.99,
          "name": "Фарш из мраморной говядины МИРАТОРГ Блэк Ангус, 400г",
          "url": "https://lenta.com/product/farsh-iz-mramornojj-govyadiny-blek-angus-ohl-rossiya-400g-334401/",
          "stock": 2,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "rice": [
        {
          "pack": 1000,
          "price": 114.99,
          "name": "Рис длиннозерный ЛЕНТА пропаренный 1-й сорт, 1кг",
          "url": "https://lenta.com/product/ris-proparennyjj-dlinnozernyjj-pervyjj-sort-rossiya-1000g-713509/",
          "stock": 26,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 400,
          "price": 99.99,
          "name": "Рис длиннозерный ЛЕНТА Жасмин, 5х80г",
          "url": "https://lenta.com/product/zhasmin-dlinnozernyjj-zhasmin-80g5pak-rossiya-400g-700330/",
          "stock": 22,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 900,
          "price": 239.99,
          "name": "Рис длиннозерный МИСТРАЛЬ Янтарь высший сорт, 900г",
          "url": "https://lenta.com/product/ris-yantar-vs-rossiya-900g-21368/",
          "stock": 14,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 500,
          "price": 214.99,
          "name": "Рис длиннозерный МИСТРАЛЬ Жасмин, 500г",
          "url": "https://lenta.com/product/ris-zhasmin-rossiya-500g-59378/",
          "stock": 14,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "carrot": [
        {
          "pack": 1000,
          "price": 89.99,
          "name": "Морковь мытая, 1кг",
          "url": "https://lenta.com/product/morkov-mytaya-pe-1000g-13021/",
          "stock": 7,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "lentils": [
        {
          "pack": 450,
          "price": 84.99,
          "name": "Чечевица красная ЛЕНТА, 450г",
          "url": "https://lenta.com/product/chechevica-krasnaya-rossiya-450g-686669/",
          "stock": 23,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "fish": [
        {
          "pack": 400,
          "price": 349.99,
          "name": "Минтай замороженный ЛЕНТА филе порционное без кожи, 400г",
          "url": "https://lenta.com/product/mintajj-file-porcionnoe-bez-kozhi-zam-rossiya-400g-703944/",
          "stock": 17,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "mushroom": [
        {
          "pack": 400,
          "price": 179.99,
          "name": "Шампиньоны ЛЕНТА FRESH, 400г",
          "url": "https://lenta.com/product/griby-shampinony-svezhie-400g-558630/",
          "stock": 6,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 250,
          "price": 139.99,
          "name": "Шампиньоны ЛЕНТА FRESH, 250г",
          "url": "https://lenta.com/product/griby-shampinony-250g-558639/",
          "stock": 3,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "peanut": [
        {
          "pack": 340,
          "price": 179.99,
          "name": "Паста арахисовая DELISSE Crunchy, 340г",
          "url": "https://lenta.com/product/pasta-arahisovaya-crunchy-rossiya-340g-668945/",
          "stock": 33,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 250,
          "price": 189.99,
          "name": "Паста арахисовая ЛЕНТА LIFE, 250г",
          "url": "https://lenta.com/product/arahisovaya-pasta-rossiya-250g-694404/",
          "stock": 23,
          "at": 1798043873291,
          "shop": 1453
        }
      ],
      "beans": [
        {
          "pack": 700,
          "price": 109.99,
          "name": "Фасоль красная/пестрая 365 ДНЕЙ, 700г",
          "url": "https://lenta.com/product/fasol-krasnayapestraya-rossiya-700g-594478/",
          "stock": 20,
          "at": 1798043873291,
          "shop": 1453
        },
        {
          "pack": 450,
          "price": 144.99,
          "name": "Фасоль красная ЛЕНТА, 450г",
          "url": "https://lenta.com/product/fasol-krasnaya-prodovolstvennaya-rossiya-450g-440342/",
          "stock": 7,
          "at": 1798043873291,
          "shop": 1453
        }
      ]
    }
  }
};

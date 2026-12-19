import pg from "pg";

const { Client } = pg;

const SEED_SQL = `
do $$
declare
  v1_id uuid;
  s1_id uuid;
  s2_id uuid;
  v2_id uuid;
  s3_id uuid;
  s4_id uuid;
begin
  -- Demo Video 1: HSK 1 Everyday Greeting & Coffee Shop (Contiguous 0-15s & 15-30s)
  insert into public.mandarin_videos (
    title, slug, description, source_type, video_url, youtube_id, thumbnail_url,
    hsk_level, category, duration_seconds, is_published
  )
  values (
    'Sapaan & Pesan Kopi di Kafe — Percakapan Pemula',
    'percakapan-pertama-di-kafe',
    'Latihan percakapan sehari-hari level HSK 1–2. Pelajari sapaan hangat, menanyakan kabar, dan memesan kopi. Setiap section berdurasi 15 detik dengan timestamp presisi.',
    'youtube',
    'https://www.youtube.com/watch?v=McZW0iDsZns',
    'McZW0iDsZns',
    'https://img.youtube.com/vi/McZW0iDsZns/hqdefault.jpg',
    1, 'Drama', 30, true
  )
  on conflict (slug) do update set
    title = excluded.title,
    description = excluded.description,
    duration_seconds = excluded.duration_seconds
  returning id into v1_id;

  delete from public.mandarin_captions where video_id = v1_id;
  delete from public.mandarin_sections where video_id = v1_id;

  -- Section 1: 0s -> 15s (3 kalimat pas @5 detik, tanpa jeda kosong)
  insert into public.mandarin_sections (video_id, section_order, title, start_time, end_time)
  values (v1_id, 1, 'Section 1 · Sapaan & Kabar', 0, 15)
  returning id into s1_id;

  -- Section 2: 15s -> 30s (3 kalimat pas @5 detik, tanpa jeda kosong)
  insert into public.mandarin_sections (video_id, section_order, title, start_time, end_time)
  values (v1_id, 2, 'Section 2 · Pesan Kopi', 15, 30)
  returning id into s2_id;

  insert into public.mandarin_captions (
    video_id, section_id, line_order, start_time, end_time, hanzi, pinyin, meaning_id, meaning_en, tokens
  ) values
  (
    v1_id, s1_id, 1, 0, 5,
    '你好！好久不见，你最近怎么样？',
    'Nǐ hǎo! Hǎojiǔ bújiàn, nǐ zuìjìn zěnmeyàng?',
    'Halo! Lama tidak bertemu, bagaimana kabarmu belakangan ini?',
    'Hello! Long time no see, how have you been lately?',
    '[
      {"text":"你好","pinyin":"nǐ hǎo","meaning_id":"halo","meaning_en":"hello","hsk_level":1,"chars":[{"char":"你","pinyin":"nǐ","meaning_id":"kamu","meaning_en":"you","hsk_level":1},{"char":"好","pinyin":"hǎo","meaning_id":"baik","meaning_en":"good","hsk_level":1}]},
      {"text":"！","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"好久不见","pinyin":"hǎojiǔ bújiàn","meaning_id":"lama tidak bertemu","meaning_en":"long time no see","hsk_level":2,"chars":[{"char":"好","pinyin":"hǎo","meaning_id":"sangat/baik","meaning_en":"very/good","hsk_level":1},{"char":"久","pinyin":"jiǔ","meaning_id":"lama","meaning_en":"long time","hsk_level":3},{"char":"不","pinyin":"bú","meaning_id":"tidak","meaning_en":"not","hsk_level":1},{"char":"见","pinyin":"jiàn","meaning_id":"bertemu","meaning_en":"see/meet","hsk_level":1}]},
      {"text":"，","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"你","pinyin":"nǐ","meaning_id":"kamu","meaning_en":"you","hsk_level":1,"chars":[{"char":"你","pinyin":"nǐ","meaning_id":"kamu","meaning_en":"you","hsk_level":1}]},
      {"text":"最近","pinyin":"zuìjìn","meaning_id":"belakangan ini","meaning_en":"recently","hsk_level":3,"chars":[{"char":"最","pinyin":"zuì","meaning_id":"paling","meaning_en":"most","hsk_level":2},{"char":"近","pinyin":"jìn","meaning_id":"dekat","meaning_en":"near","hsk_level":2}]},
      {"text":"怎么样","pinyin":"zěnmeyàng","meaning_id":"bagaimana","meaning_en":"how is it","hsk_level":1,"chars":[{"char":"怎","pinyin":"zěn","meaning_id":"bagaimana","meaning_en":"how","hsk_level":1},{"char":"么","pinyin":"me","meaning_id":"partikel","meaning_en":"suffix","hsk_level":1},{"char":"样","pinyin":"yàng","meaning_id":"rupa/keadaan","meaning_en":"manner/appearance","hsk_level":2}]},
      {"text":"？","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v1_id, s1_id, 2, 5, 10,
    '我很好，谢谢！今天天气真不错。',
    'Wǒ hěn hǎo, xièxie! Jīntiān tiānqì zhēn búcuò.',
    'Saya sangat baik, terima kasih! Cuaca hari ini sungguh bagus.',
    'I am very well, thank you! The weather today is really nice.',
    '[
      {"text":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I / me","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1}]},
      {"text":"很","pinyin":"hěn","meaning_id":"sangat","meaning_en":"very","hsk_level":1,"chars":[{"char":"很","pinyin":"hěn","meaning_id":"sangat","meaning_en":"very","hsk_level":1}]},
      {"text":"好","pinyin":"hǎo","meaning_id":"baik","meaning_en":"good","hsk_level":1,"chars":[{"char":"好","pinyin":"hǎo","meaning_id":"baik","meaning_en":"good","hsk_level":1}]},
      {"text":"，","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"谢谢","pinyin":"xièxie","meaning_id":"terima kasih","meaning_en":"thank you","hsk_level":1,"chars":[{"char":"谢","pinyin":"xiè","meaning_id":"berterima kasih","meaning_en":"thank","hsk_level":1},{"char":"谢","pinyin":"xie","meaning_id":"berterima kasih","meaning_en":"thank","hsk_level":1}]},
      {"text":"！","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"今天","pinyin":"jīntiān","meaning_id":"hari ini","meaning_en":"today","hsk_level":1,"chars":[{"char":"今","pinyin":"jīn","meaning_id":"sekarang","meaning_en":"now/present","hsk_level":1},{"char":"天","pinyin":"tiān","meaning_id":"hari / langit","meaning_en":"day / sky","hsk_level":1}]},
      {"text":"天气","pinyin":"tiānqì","meaning_id":"cuaca","meaning_en":"weather","hsk_level":1,"chars":[{"char":"天","pinyin":"tiān","meaning_id":"langit","meaning_en":"sky","hsk_level":1},{"char":"气","pinyin":"qì","meaning_id":"udara","meaning_en":"air","hsk_level":1}]},
      {"text":"真","pinyin":"zhēn","meaning_id":"sungguh / benar-benar","meaning_en":"really / truly","hsk_level":2,"chars":[{"char":"真","pinyin":"zhēn","meaning_id":"sungguh","meaning_en":"true/really","hsk_level":2}]},
      {"text":"不错","pinyin":"búcuò","meaning_id":"bagus / tidak buruk","meaning_en":"not bad / pretty good","hsk_level":2,"chars":[{"char":"不","pinyin":"bú","meaning_id":"tidak","meaning_en":"not","hsk_level":1},{"char":"错","pinyin":"cuò","meaning_id":"salah","meaning_en":"wrong","hsk_level":2}]},
      {"text":"。","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v1_id, s1_id, 3, 10, 15,
    '是啊，我非常喜欢在这里聊天。',
    'Shì a, wǒ fēicháng xǐhuan zài zhèlǐ liáotiān.',
    'Benar sekali, saya sangat suka mengobrol di sini.',
    'Indeed, I really like chatting here.',
    '[
      {"text":"是","pinyin":"shì","meaning_id":"adalah / benar","meaning_en":"to be / yes","hsk_level":1,"chars":[{"char":"是","pinyin":"shì","meaning_id":"benar","meaning_en":"yes/be","hsk_level":1}]},
      {"text":"啊","pinyin":"a","meaning_id":"partikel penegas","meaning_en":"modal particle","hsk_level":3,"chars":[{"char":"啊","pinyin":"a","meaning_id":"partikel seru","meaning_en":"particle","hsk_level":3}]},
      {"text":"，","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1}]},
      {"text":"非常","pinyin":"fēicháng","meaning_id":"sangat / luar biasa","meaning_en":"extremely / very","hsk_level":2,"chars":[{"char":"非","pinyin":"fēi","meaning_id":"bukan","meaning_en":"not","hsk_level":2},{"char":"常","pinyin":"cháng","meaning_id":"biasa / sering","meaning_en":"usual / often","hsk_level":2}]},
      {"text":"喜欢","pinyin":"xǐhuan","meaning_id":"suka","meaning_en":"to like","hsk_level":1,"chars":[{"char":"喜","pinyin":"xǐ","meaning_id":"senang","meaning_en":"happy / fond of","hsk_level":1},{"char":"欢","pinyin":"huan","meaning_id":"gembira","meaning_en":"joyous","hsk_level":1}]},
      {"text":"在","pinyin":"zài","meaning_id":"di / sedang","meaning_en":"at / in","hsk_level":1,"chars":[{"char":"在","pinyin":"zài","meaning_id":"di","meaning_en":"at","hsk_level":1}]},
      {"text":"这里","pinyin":"zhèlǐ","meaning_id":"di sini","meaning_en":"here","hsk_level":1,"chars":[{"char":"这","pinyin":"zhè","meaning_id":"ini","meaning_en":"this","hsk_level":1},{"char":"里","pinyin":"lǐ","meaning_id":"dalam","meaning_en":"inside","hsk_level":1}]},
      {"text":"聊天","pinyin":"liáotiān","meaning_id":"mengobrol","meaning_en":"to chat","hsk_level":3,"chars":[{"char":"聊","pinyin":"liáo","meaning_id":"ngobrol","meaning_en":"chat","hsk_level":3},{"char":"天","pinyin":"tiān","meaning_id":"langit / hari","meaning_en":"sky / day","hsk_level":1}]},
      {"text":"。","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v1_id, s2_id, 4, 15, 20,
    '你想喝点什么？咖啡还是茶？',
    'Nǐ xiǎng hē diǎn shénme? Kāfēi háishì chá?',
    'Kamu mau minum apa? Kopi atau teh?',
    'What would you like to drink? Coffee or tea?',
    '[
      {"text":"你","pinyin":"nǐ","meaning_id":"kamu","meaning_en":"you","hsk_level":1,"chars":[{"char":"你","pinyin":"nǐ","meaning_id":"kamu","meaning_en":"you","hsk_level":1}]},
      {"text":"想","pinyin":"xiǎng","meaning_id":"ingin / berpikir","meaning_en":"want / think","hsk_level":1,"chars":[{"char":"想","pinyin":"xiǎng","meaning_id":"ingin","meaning_en":"want","hsk_level":1}]},
      {"text":"喝","pinyin":"hē","meaning_id":"minum","meaning_en":"to drink","hsk_level":1,"chars":[{"char":"喝","pinyin":"hē","meaning_id":"minum","meaning_en":"drink","hsk_level":1}]},
      {"text":"点","pinyin":"diǎn","meaning_id":"sedikit","meaning_en":"a little","hsk_level":1,"chars":[{"char":"点","pinyin":"diǎn","meaning_id":"sedikit / titik","meaning_en":"a bit / dot","hsk_level":1}]},
      {"text":"什么","pinyin":"shénme","meaning_id":"apa","meaning_en":"what","hsk_level":1,"chars":[{"char":"什","pinyin":"shén","meaning_id":"apa","meaning_en":"what","hsk_level":1},{"char":"么","pinyin":"me","meaning_id":"partikel","meaning_en":"suffix","hsk_level":1}]},
      {"text":"？","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"咖啡","pinyin":"kāfēi","meaning_id":"kopi","meaning_en":"coffee","hsk_level":2,"chars":[{"char":"咖","pinyin":"kā","meaning_id":"kopi (fonetik)","meaning_en":"coffee","hsk_level":2},{"char":"啡","pinyin":"fēi","meaning_id":"kopi (fonetik)","meaning_en":"coffee","hsk_level":2}]},
      {"text":"还是","pinyin":"háishì","meaning_id":"atau (dalam pertanyaan)","meaning_en":"or (in questions)","hsk_level":3,"chars":[{"char":"还","pinyin":"hái","meaning_id":"masih","meaning_en":"still","hsk_level":2},{"char":"是","pinyin":"shì","meaning_id":"adalah","meaning_en":"be","hsk_level":1}]},
      {"text":"茶","pinyin":"chá","meaning_id":"teh","meaning_en":"tea","hsk_level":1,"chars":[{"char":"茶","pinyin":"chá","meaning_id":"teh","meaning_en":"tea","hsk_level":1}]},
      {"text":"？","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v1_id, s2_id, 5, 20, 25,
    '我要一杯热咖啡，不要太甜。',
    'Wǒ yào yì bēi rè kāfēi, bú yào tài tián.',
    'Saya mau satu cangkir kopi panas, jangan terlalu manis.',
    'I would like a cup of hot coffee, not too sweet.',
    '[
      {"text":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1}]},
      {"text":"要","pinyin":"yào","meaning_id":"mau / butuh","meaning_en":"want / need","hsk_level":2,"chars":[{"char":"要","pinyin":"yào","meaning_id":"mau","meaning_en":"want","hsk_level":2}]},
      {"text":"一","pinyin":"yì","meaning_id":"satu","meaning_en":"one","hsk_level":1,"chars":[{"char":"一","pinyin":"yī","meaning_id":"satu","meaning_en":"one","hsk_level":1}]},
      {"text":"杯","pinyin":"bēi","meaning_id":"cangkir / gelas","meaning_en":"cup / glass","hsk_level":1,"chars":[{"char":"杯","pinyin":"bēi","meaning_id":"cangkir","meaning_en":"cup","hsk_level":1}]},
      {"text":"热","pinyin":"rè","meaning_id":"panas","meaning_en":"hot","hsk_level":1,"chars":[{"char":"热","pinyin":"rè","meaning_id":"panas","meaning_en":"hot","hsk_level":1}]},
      {"text":"咖啡","pinyin":"kāfēi","meaning_id":"kopi","meaning_en":"coffee","hsk_level":2,"chars":[{"char":"咖","pinyin":"kā","meaning_id":"kopi","meaning_en":"coffee","hsk_level":2},{"char":"啡","pinyin":"fēi","meaning_id":"kopi","meaning_en":"coffee","hsk_level":2}]},
      {"text":"，","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"不要","pinyin":"bú yào","meaning_id":"jangan / tidak mau","meaning_en":"do not want / don''t","hsk_level":2,"chars":[{"char":"不","pinyin":"bú","meaning_id":"tidak","meaning_en":"not","hsk_level":1},{"char":"要","pinyin":"yào","meaning_id":"mau","meaning_en":"want","hsk_level":2}]},
      {"text":"太","pinyin":"tài","meaning_id":"terlalu","meaning_en":"too","hsk_level":1,"chars":[{"char":"太","pinyin":"tài","meaning_id":"terlalu","meaning_en":"too","hsk_level":1}]},
      {"text":"甜","pinyin":"tián","meaning_id":"manis","meaning_en":"sweet","hsk_level":3,"chars":[{"char":"甜","pinyin":"tián","meaning_id":"manis","meaning_en":"sweet","hsk_level":3}]},
      {"text":"。","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v1_id, s2_id, 6, 25, 30,
    '没问题！今天我请客。',
    'Méi wèntí! Jīntiān wǒ qǐngkè.',
    'Tidak masalah! Hari ini saya yang traktir.',
    'No problem! Today it is my treat.',
    '[
      {"text":"没问题","pinyin":"méi wèntí","meaning_id":"tidak masalah","meaning_en":"no problem","hsk_level":2,"chars":[{"char":"没","pinyin":"méi","meaning_id":"tidak ada","meaning_en":"no/not","hsk_level":1},{"char":"问","pinyin":"wèn","meaning_id":"bertanya","meaning_en":"ask","hsk_level":2},{"char":"题","pinyin":"tí","meaning_id":"soal/topik","meaning_en":"topic/question","hsk_level":2}]},
      {"text":"！","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"今天","pinyin":"jīntiān","meaning_id":"hari ini","meaning_en":"today","hsk_level":1,"chars":[{"char":"今","pinyin":"jīn","meaning_id":"sekarang","meaning_en":"now","hsk_level":1},{"char":"天","pinyin":"tiān","meaning_id":"hari","meaning_en":"day","hsk_level":1}]},
      {"text":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1}]},
      {"text":"请客","pinyin":"qǐngkè","meaning_id":"mentraktir","meaning_en":"to treat (someone)","hsk_level":4,"chars":[{"char":"请","pinyin":"qǐng","meaning_id":"silakan / mengundang","meaning_en":"invite / please","hsk_level":1},{"char":"客","pinyin":"kè","meaning_id":"tamu","meaning_en":"guest","hsk_level":2}]},
      {"text":"。","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  );

  -- Demo Video 2: HSK 3 Drama Scene (Contiguous 0-12s & 12-24s)
  insert into public.mandarin_videos (
    title, slug, description, source_type, video_url, youtube_id, thumbnail_url,
    hsk_level, category, duration_seconds, is_published
  )
  values (
    'Dialog Drama: Jangan Menyerah pada Mimpimu',
    'dialog-drama-jangan-menyerah',
    'Potongan dialog penuh semangat untuk level menengah (HSK 3). Pelajari kosakata motivasi dan ekspresi natural dalam drama modern Tiongkok. Dibagi menjadi 2 section rapi @12 detik.',
    'youtube',
    'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    'aqz-KE-bpKQ',
    'https://img.youtube.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    3, 'Drama', 24, true
  )
  on conflict (slug) do update set
    title = excluded.title,
    description = excluded.description,
    duration_seconds = excluded.duration_seconds
  returning id into v2_id;

  delete from public.mandarin_captions where video_id = v2_id;
  delete from public.mandarin_sections where video_id = v2_id;

  -- Section 1: 0s -> 12s (2 kalimat pas @6 detik)
  insert into public.mandarin_sections (video_id, section_order, title, start_time, end_time)
  values (v2_id, 1, 'Section 1 · Menghadapi Kesulitan', 0, 12)
  returning id into s3_id;

  -- Section 2: 12s -> 24s (2 kalimat pas @6 detik)
  insert into public.mandarin_sections (video_id, section_order, title, start_time, end_time)
  values (v2_id, 2, 'Section 2 · Saling Menyemangati', 12, 24)
  returning id into s4_id;

  insert into public.mandarin_captions (
    video_id, section_id, line_order, start_time, end_time, hanzi, pinyin, meaning_id, meaning_en, tokens
  ) values
  (
    v2_id, s3_id, 1, 0, 6,
    '虽然现在很困难，但是我们不能放弃。',
    'Suīrán xiànzài hěn kùnnan, dànshì wǒmen bù néng fàngqì.',
    'Meskipun sekarang sangat sulit, tetapi kita tidak boleh menyerah.',
    'Although it is very difficult right now, we cannot give up.',
    '[
      {"text":"虽然","pinyin":"suīrán","meaning_id":"meskipun","meaning_en":"although","hsk_level":3,"chars":[{"char":"虽","pinyin":"suī","meaning_id":"meskipun","meaning_en":"although","hsk_level":3},{"char":"然","pinyin":"rán","meaning_id":"demikian","meaning_en":"so","hsk_level":3}]},
      {"text":"现在","pinyin":"xiànzài","meaning_id":"sekarang","meaning_en":"now","hsk_level":1,"chars":[{"char":"现","pinyin":"xiàn","meaning_id":"tampak/kini","meaning_en":"present","hsk_level":1},{"char":"在","pinyin":"zài","meaning_id":"ada/di","meaning_en":"at","hsk_level":1}]},
      {"text":"很","pinyin":"hěn","meaning_id":"sangat","meaning_en":"very","hsk_level":1,"chars":[{"char":"很","pinyin":"hěn","meaning_id":"sangat","meaning_en":"very","hsk_level":1}]},
      {"text":"困难","pinyin":"kùnnan","meaning_id":"sulit / kesulitan","meaning_en":"difficult / difficulty","hsk_level":4,"chars":[{"char":"困","pinyin":"kùn","meaning_id":"terjebak/mengantuk","meaning_en":"trapped/sleepy","hsk_level":4},{"char":"难","pinyin":"nan","meaning_id":"sulit","meaning_en":"hard/difficult","hsk_level":3}]},
      {"text":"，","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"但是","pinyin":"dànshì","meaning_id":"tetapi","meaning_en":"but / however","hsk_level":2,"chars":[{"char":"但","pinyin":"dàn","meaning_id":"tapi","meaning_en":"but","hsk_level":2},{"char":"是","pinyin":"shì","meaning_id":"adalah","meaning_en":"be","hsk_level":1}]},
      {"text":"我们","pinyin":"wǒmen","meaning_id":"kita / kami","meaning_en":"we / us","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1},{"char":"们","pinyin":"men","meaning_id":"jamak","meaning_en":"plural","hsk_level":1}]},
      {"text":"不能","pinyin":"bù néng","meaning_id":"tidak boleh / tidak bisa","meaning_en":"cannot / must not","hsk_level":1,"chars":[{"char":"不","pinyin":"bù","meaning_id":"tidak","meaning_en":"not","hsk_level":1},{"char":"能","pinyin":"néng","meaning_id":"bisa","meaning_en":"can","hsk_level":1}]},
      {"text":"放弃","pinyin":"fàngqì","meaning_id":"menyerah","meaning_en":"to give up","hsk_level":4,"chars":[{"char":"放","pinyin":"fàng","meaning_id":"melepas","meaning_en":"release/put","hsk_level":3},{"char":"弃","pinyin":"qì","meaning_id":"membuang","meaning_en":"abandon","hsk_level":4}]},
      {"text":"。","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v2_id, s3_id, 2, 6, 12,
    '只要坚持下去，一定会有办法的。',
    'Zhǐyào jiānchí xiàqù, yídìng huì yǒu bànfǎ de.',
    'Asalkan terus bertahan, pasti akan ada jalan keluarnya.',
    'As long as we keep going, there will definitely be a way.',
    '[
      {"text":"只要","pinyin":"zhǐyào","meaning_id":"asalkan","meaning_en":"as long as","hsk_level":4,"chars":[{"char":"只","pinyin":"zhǐ","meaning_id":"hanya","meaning_en":"only","hsk_level":3},{"char":"要","pinyin":"yào","meaning_id":"mau/butuh","meaning_en":"need","hsk_level":2}]},
      {"text":"坚持","pinyin":"jiānchí","meaning_id":"bertahan / gigih","meaning_en":"to persist","hsk_level":4,"chars":[{"char":"坚","pinyin":"jiān","meaning_id":"kuat/teguh","meaning_en":"firm","hsk_level":4},{"char":"持","pinyin":"chí","meaning_id":"memegang","meaning_en":"hold","hsk_level":4}]},
      {"text":"下去","pinyin":"xiàqù","meaning_id":"terus berlanjut","meaning_en":"go on / continue","hsk_level":3,"chars":[{"char":"下","pinyin":"xià","meaning_id":"bawah/lanjut","meaning_en":"down","hsk_level":1},{"char":"去","pinyin":"qù","meaning_id":"pergi","meaning_en":"go","hsk_level":1}]},
      {"text":"，","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"一定","pinyin":"yídìng","meaning_id":"pasti","meaning_en":"definitely","hsk_level":3,"chars":[{"char":"一","pinyin":"yí","meaning_id":"satu","meaning_en":"one","hsk_level":1},{"char":"定","pinyin":"dìng","meaning_id":"tetap/pasti","meaning_en":"fixed/certain","hsk_level":3}]},
      {"text":"会","pinyin":"huì","meaning_id":"akan / bisa","meaning_en":"will / can","hsk_level":1,"chars":[{"char":"会","pinyin":"huì","meaning_id":"akan","meaning_en":"will","hsk_level":1}]},
      {"text":"有","pinyin":"yǒu","meaning_id":"ada / punya","meaning_en":"to have / there is","hsk_level":1,"chars":[{"char":"有","pinyin":"yǒu","meaning_id":"ada","meaning_en":"have","hsk_level":1}]},
      {"text":"办法","pinyin":"bànfǎ","meaning_id":"cara / solusi","meaning_en":"way / method","hsk_level":3,"chars":[{"char":"办","pinyin":"bàn","meaning_id":"mengurus","meaning_en":"handle","hsk_level":3},{"char":"法","pinyin":"fǎ","meaning_id":"metode/hukum","meaning_en":"method/law","hsk_level":3}]},
      {"text":"的","pinyin":"de","meaning_id":"partikel penegas","meaning_en":"structural particle","hsk_level":1,"chars":[{"char":"的","pinyin":"de","meaning_id":"milik/partikel","meaning_en":"of/particle","hsk_level":1}]},
      {"text":"。","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v2_id, s4_id, 3, 12, 18,
    '谢谢你一直相信我，给我这么大的鼓励。',
    'Xièxie nǐ yìzhí xiāngxìn wǒ, gěi wǒ zhème dà de gǔlì.',
    'Terima kasih kamu selalu percaya padaku, dan memberiku semangat sebesar ini.',
    'Thank you for always believing in me and giving me such great encouragement.',
    '[
      {"text":"谢谢","pinyin":"xièxie","meaning_id":"terima kasih","meaning_en":"thank you","hsk_level":1,"chars":[{"char":"谢","pinyin":"xiè","meaning_id":"terima kasih","meaning_en":"thank","hsk_level":1},{"char":"谢","pinyin":"xie","meaning_id":"terima kasih","meaning_en":"thank","hsk_level":1}]},
      {"text":"你","pinyin":"nǐ","meaning_id":"kamu","meaning_en":"you","hsk_level":1,"chars":[{"char":"你","pinyin":"nǐ","meaning_id":"kamu","meaning_en":"you","hsk_level":1}]},
      {"text":"一直","pinyin":"yìzhí","meaning_id":"selalu / terus-menerus","meaning_en":"always / continuously","hsk_level":3,"chars":[{"char":"一","pinyin":"yì","meaning_id":"satu","meaning_en":"one","hsk_level":1},{"char":"直","pinyin":"zhí","meaning_id":"lurus","meaning_en":"straight","hsk_level":3}]},
      {"text":"相信","pinyin":"xiāngxìn","meaning_id":"percaya","meaning_en":"to believe / trust","hsk_level":3,"chars":[{"char":"相","pinyin":"xiāng","meaning_id":"saling","meaning_en":"mutual","hsk_level":3},{"char":"信","pinyin":"xìn","meaning_id":"percaya","meaning_en":"trust","hsk_level":3}]},
      {"text":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"me","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"me","hsk_level":1}]},
      {"text":"，","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"给","pinyin":"gěi","meaning_id":"memberi","meaning_en":"to give","hsk_level":2,"chars":[{"char":"给","pinyin":"gěi","meaning_id":"memberi","meaning_en":"give","hsk_level":2}]},
      {"text":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"me","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"me","hsk_level":1}]},
      {"text":"这么","pinyin":"zhème","meaning_id":"begitu / seperti ini","meaning_en":"so / this much","hsk_level":3,"chars":[{"char":"这","pinyin":"zhè","meaning_id":"ini","meaning_en":"this","hsk_level":1},{"char":"么","pinyin":"me","meaning_id":"partikel","meaning_en":"suffix","hsk_level":1}]},
      {"text":"大","pinyin":"dà","meaning_id":"besar","meaning_en":"big / great","hsk_level":1,"chars":[{"char":"大","pinyin":"dà","meaning_id":"besar","meaning_en":"big","hsk_level":1}]},
      {"text":"的","pinyin":"de","meaning_id":"yang / milik","meaning_en":"of","hsk_level":1,"chars":[{"char":"的","pinyin":"de","meaning_id":"partikel","meaning_en":"of","hsk_level":1}]},
      {"text":"鼓励","pinyin":"gǔlì","meaning_id":"semangat / dorongan","meaning_en":"encouragement","hsk_level":4,"chars":[{"char":"鼓","pinyin":"gǔ","meaning_id":"gendang / menyemangati","meaning_en":"drum / rouse","hsk_level":4},{"char":"励","pinyin":"lì","meaning_id":"mendorong","meaning_en":"encourage","hsk_level":4}]},
      {"text":"。","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  ),
  (
    v2_id, s4_id, 4, 18, 24,
    '加油！我们一起努力实现梦想吧！',
    'Jiāyóu! Wǒmen yìqǐ nǔlì shíxiàn mèngxiǎng ba!',
    'Semangat! Mari kita berusaha bersama mewujudkan impian!',
    'Keep it up! Let us work hard together to achieve our dreams!',
    '[
      {"text":"加油","pinyin":"jiāyóu","meaning_id":"semangat!","meaning_en":"keep it up! / go for it!","hsk_level":4,"chars":[{"char":"加","pinyin":"jiā","meaning_id":"tambah","meaning_en":"add","hsk_level":3},{"char":"油","pinyin":"yóu","meaning_id":"minyak","meaning_en":"oil / fuel","hsk_level":4}]},
      {"text":"！","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true},
      {"text":"我们","pinyin":"wǒmen","meaning_id":"kita","meaning_en":"we","hsk_level":1,"chars":[{"char":"我","pinyin":"wǒ","meaning_id":"saya","meaning_en":"I","hsk_level":1},{"char":"们","pinyin":"men","meaning_id":"jamak","meaning_en":"plural","hsk_level":1}]},
      {"text":"一起","pinyin":"yìqǐ","meaning_id":"bersama-sama","meaning_en":"together","hsk_level":2,"chars":[{"char":"一","pinyin":"yì","meaning_id":"satu","meaning_en":"one","hsk_level":1},{"char":"起","pinyin":"qǐ","meaning_id":"bangkit","meaning_en":"rise","hsk_level":2}]},
      {"text":"努力","pinyin":"nǔlì","meaning_id":"berusaha keras","meaning_en":"to work hard","hsk_level":3,"chars":[{"char":"努","pinyin":"nǔ","meaning_id":"berusaha","meaning_en":"exert","hsk_level":3},{"char":"力","pinyin":"lì","meaning_id":"tenaga","meaning_en":"strength","hsk_level":3}]},
      {"text":"实现","pinyin":"shíxiàn","meaning_id":"mewujudkan","meaning_en":"to achieve / realize","hsk_level":5,"chars":[{"char":"实","pinyin":"shí","meaning_id":"nyata","meaning_en":"real","hsk_level":3},{"char":"现","pinyin":"xiàn","meaning_id":"muncul","meaning_en":"appear","hsk_level":1}]},
      {"text":"梦想","pinyin":"mèngxiǎng","meaning_id":"impian / cita-cita","meaning_en":"dream","hsk_level":5,"chars":[{"char":"梦","pinyin":"mèng","meaning_id":"mimpi","meaning_en":"dream","hsk_level":4},{"char":"想","pinyin":"xiǎng","meaning_id":"berpikir / ingin","meaning_en":"think / want","hsk_level":1}]},
      {"text":"吧","pinyin":"ba","meaning_id":"yuk / lah (ajakan)","meaning_en":"suggestion particle","hsk_level":2,"chars":[{"char":"吧","pinyin":"ba","meaning_id":"partikel ajakan","meaning_en":"particle","hsk_level":2}]},
      {"text":"！","pinyin":"","meaning_id":"","meaning_en":"","hsk_level":null,"is_punctuation":true}
    ]'::jsonb
  );
end $$;
`;

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL tidak ditemukan di .env");
    process.exit(1);
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost") ? false : { rejectUnauthorized: false },
  });

  try {
    console.log("Menghubungkan ke database...");
    await client.connect();
    console.log("Mengisi 2 video demo Daily Mandarin (section & timestamp rapi)...");
    await client.query(SEED_SQL);
    console.log("Sukses! 2 video demo berhasil ditambahkan.");
  } catch (err) {
    console.error("Gagal seed data:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();

/**
 * Foto slider "Popular Models" (disimpan di public/models/<key>.jpg).
 * Semua foto dari Wikimedia Commons dengan lisensi bebas (Public domain, CC0, CC BY, CC BY-SA).
 * Lisensi CC BY / CC BY-SA mewajibkan nama pembuat & lisensi dicantumkan: ditampilkan lewat
 * tombol "Kredit foto" di bawah slider. Jika mengganti foto, perbarui juga datanya di sini.
 */
export interface ModelPhoto {
  file: string;
  author: string;
  license: string;
  licenseUrl: string;
  source: string;
}

export const MODEL_PHOTOS: Record<string, ModelPhoto> = {
  'corolla-ke70': { file: "1983 Toyota Corolla (KE70) CS sedan (2015-07-03) 01.jpg", author: "OSX", license: "Public domain", licenseUrl: "", source: "https://commons.wikimedia.org/wiki/File:1983_Toyota_Corolla_(KE70)_CS_sedan_(2015-07-03)_01.jpg" },
  'ae86-trueno': { file: "Toyota Sprinter Trueno AE86 2 door.jpg", author: "SprinterTrueno1985", license: "CC0", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en", source: "https://commons.wikimedia.org/wiki/File:Toyota_Sprinter_Trueno_AE86_2_door.jpg" },
  'starlet-kp61': { file: "Toyota Starlet S (KP61) front.jpg", author: "Tokumeigakarinoaoshima", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Toyota_Starlet_S_(KP61)_front.jpg" },
  'land-cruiser-fj40': { file: "Toyota Land Cruiser FJ40 in Bromo.jpg", author: "Hugo van den Bos", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", source: "https://commons.wikimedia.org/wiki/File:Toyota_Land_Cruiser_FJ40_in_Bromo.jpg" },
  'hilux-n20': { file: "Toyota Hilux RN20 (15959791349).jpg", author: "Jeremy from Sydney, Australia", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", source: "https://commons.wikimedia.org/wiki/File:Toyota_Hilux_RN20_(15959791349).jpg" },
  'celica-ta22': { file: "1971 Toyota Celica Coupe 1600GT TA22.jpg", author: "TTTNIS", license: "CC0", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en", source: "https://commons.wikimedia.org/wiki/File:1971_Toyota_Celica_Coupe_1600GT_TA22.jpg" },
  'crown-s120': { file: "Toyota Crown (S120) (8201550123).jpg", author: "Riley from Christchurch, New Zealand", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", source: "https://commons.wikimedia.org/wiki/File:Toyota_Crown_(S120)_(8201550123).jpg" },
  'supra-mk2': { file: "1982-1983 Toyota Celica XX 2000GT.jpg", author: "TTTNIS", license: "CC0", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en", source: "https://commons.wikimedia.org/wiki/File:1982-1983_Toyota_Celica_XX_2000GT.jpg" },
  'mr2-aw11': { file: "Toyota MR2 AW11 white.jpg", author: "Jacob Frey 4A", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", source: "https://commons.wikimedia.org/wiki/File:Toyota_MR2_AW11_white.jpg" },
  'cressida-mx63': { file: "1982-1984 Toyota Cressida (MX62) GL sedan 02.jpg", author: "OSX", license: "Public domain", licenseUrl: "", source: "https://commons.wikimedia.org/wiki/File:1982-1984_Toyota_Cressida_(MX62)_GL_sedan_02.jpg" },
  'mark-ii-chaser': { file: "Toyota E-GX71 Chaser GT TWIN TURBO (No.89) (23101509175).jpg", author: "\u5148\u5f93\u9697\u59cb", license: "CC0", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en", source: "https://commons.wikimedia.org/wiki/File:Toyota_E-GX71_Chaser_GT_TWIN_TURBO_(No.89)_(23101509175).jpg" },
  'soarer-z20': { file: "1986 Toyota Soarer (GZ20) Coupe.jpg", author: "Coolalabright", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0", source: "https://commons.wikimedia.org/wiki/File:1986_Toyota_Soarer_(GZ20)_Coupe.jpg" },
  'camry-v20': { file: "Toyota Camry (V20).jpg", author: "Jason Lawrence from New York", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", source: "https://commons.wikimedia.org/wiki/File:Toyota_Camry_(V20).jpg" },
  'kijang-super': { file: "Toyota Super Kijang (front), Denpasar.jpg", author: "Sabung.hamster", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Toyota_Super_Kijang_(front),_Denpasar.jpg" },
  'daihatsu-taft': { file: "Daihatsu Taft F50 25d.JPG", author: "Ceegeema", license: "Public domain", licenseUrl: "", source: "https://commons.wikimedia.org/wiki/File:Daihatsu_Taft_F50_25d.JPG" },
  'suzuki-jimny': { file: "1986 Suzuki SJ410 V (11089162095) (cropped).jpg", author: "Charlie from United Kingdom", license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0", source: "https://commons.wikimedia.org/wiki/File:1986_Suzuki_SJ410_V_(11089162095)_(cropped).jpg" },
};

export const modelPhotoSrc = (key: string) => `/models/${key}.jpg`;

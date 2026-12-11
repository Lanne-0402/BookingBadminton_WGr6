const maxCatalogSearchLength = 200;
const vietnameseVowels = [
  "aàáảãạăằắẳẵặâầấẩẫậ",
  "eèéẻẽẹêềếểễệ",
  "iìíỉĩị",
  "oòóỏõọôồốổỗộơờớởỡợ",
  "uùúủũụưừứửữự",
  "yỳýỷỹỵ",
];
const vietnameseMarks = "[\u0300\u0301\u0302\u0303\u0306\u0309\u031B\u0323]{0,2}";

const literalSearch = (value) => {
  const pattern = Array.from(value.normalize("NFC"), (character) => {
    const lowercase = character.toLowerCase();
    const vowels = vietnameseVowels.find((group) => group.includes(lowercase));
    // Chấp nhận cả dấu viết liền và dấu kết hợp trong dữ liệu đã lưu.
    if (vowels) return `[${vowels}]${vietnameseMarks}`;
    if (lowercase === "d" || lowercase === "đ") return "[dđ]";
    return character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }).join("");
  return new RegExp(pattern, "i");
};

module.exports = { literalSearch, maxCatalogSearchLength };

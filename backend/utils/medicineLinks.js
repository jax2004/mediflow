// Build pharmacy search links for a medicine name.
// Only the name is used (encoded). No price, no personal data.
export const buildMedicineLinks = (name) => {
  const q = encodeURIComponent(String(name).trim());
  return {
    onemg: `https://www.1mg.com/search/all?name=${q}`,
    netmeds: `https://www.netmeds.com/products?q=${q}`,
    apollo: `https://www.apollopharmacy.in/search-medicines/${q}`,
  };
};
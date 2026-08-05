import CF from "codice-fiscale-js";

export type FiscalCodeData = {
  fiscalCode: string;
  name: string;
  surname: string;
  sex: string;
  birthDate: string;
  birthPlace: string;
};

export function parseFiscalCode(fiscalCode: string): FiscalCodeData {
  const cf = new CF(fiscalCode);
  return {
    fiscalCode,
    name: cf.name,
    surname: cf.surname,
    sex: cf.gender,
    birthDate: cf.birthday.toISOString(),
    birthPlace: cf.birthplace.nome,
  };
}

export function isValidFiscalCode(fiscalCode: string) {
  try {
    const cf = new CF(fiscalCode);
    return cf.isValid();
  } catch (e) {
    return false;
  }
}

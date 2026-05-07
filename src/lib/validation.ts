export const isValidDNI = (dni: string): boolean => {
  if (!dni) return true;
  
  const cleanDni = dni.trim().toUpperCase();
  
  // Regex for DNI and NIE
  // DNI: 8 digits + 1 letter
  // NIE: X, Y or Z + 7 digits + 1 letter
  const regex = /^([0-9]{8}|[XYZ][0-9]{7})[TRWAGMYFPDXBNJZSQVHLCKE]$/i;
  
  if (!regex.test(cleanDni)) return false;

  let dniNumber = cleanDni.slice(0, -1);
  const letter = cleanDni.slice(-1);

  // Replace NIE initial letter with number
  dniNumber = dniNumber
    .replace('X', '0')
    .replace('Y', '1')
    .replace('Z', '2');

  const number = parseInt(dniNumber, 10);
  const sequence = "TRWAGMYFPDXBNJZSQVHLCKE";
  const expectedLetter = sequence[number % 23];

  return letter === expectedLetter;
};

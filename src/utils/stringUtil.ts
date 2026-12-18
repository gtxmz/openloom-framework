export function generateRandomString(length: number) {
  const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    const randomIndex = Math.floor(Math.random() * characters.length);
    result += characters[randomIndex];
  }
  return result;
}

export function generatePwd(length: number) {
  const lowerStr: string = "abcdefghijkmnpqrstuvwxyz"; //去掉ol
  const upperStr: string = "ABCDEFGHJKLMNPQRSTUVWXYZ"; //去掉IO
  const numberStr: string = "23456789"; //去掉01
  const specialStr: string = "~!@#$%^&*()-+_=,.";
  const characters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789~!@#$%^&*()-+_=,.";
  let result = "";
  if (length <= 4) {
    for (let i = 0; i < length; i++) {
      const randomIndex = Math.floor(Math.random() * characters.length);
      result += characters[randomIndex];
    }
  } else {
    let lowerNum = 1;
    let upperNum = 1;
    let numberNum = 1;
    let specialNum = 1;
    for (let i = 0; i < length - 4; i++) {
      const m = Math.ceil(Math.random() * 4);
      if (m === 4) {
        specialNum++;
      } else if (m === 3) {
        numberNum++;
      } else if (m === 2) {
        upperNum++;
      } else {
        lowerNum++;
      }
    }
    for (let i = 0; i < lowerNum; i++) {
      const randomIndex = Math.floor(Math.random() * lowerStr.length);
      result += lowerStr[randomIndex];
    }
    for (let i = 0; i < upperNum; i++) {
      const randomIndex = Math.floor(Math.random() * upperStr.length);
      result += upperStr[randomIndex];
    }
    for (let i = 0; i < numberNum; i++) {
      const randomIndex = Math.floor(Math.random() * numberStr.length);
      result += numberStr[randomIndex];
    }
    for (let i = 0; i < specialNum; i++) {
      const randomIndex = Math.floor(Math.random() * specialStr.length);
      result += specialStr[randomIndex];
    }
  }
  return result;
}

export function containsWhitespace(str: string) {
  return /\s/.test(str);
}

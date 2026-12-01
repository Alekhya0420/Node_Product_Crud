export const calculateStatus = (
  quantity: number,
  minThreshold: number,
): "in_stock" | "out_of_stock" | "low_stock" => {
  if (quantity === 0) {
    return "out_of_stock";
  }

  if (quantity <= minThreshold) {
    return "low_stock";
  }

  return "in_stock";
};
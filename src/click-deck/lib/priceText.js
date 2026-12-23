export const priceText = (price) => (price == null ? null : price === 0 ? 'free' : `$${price.toFixed(2)}`)

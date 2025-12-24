// This file now only handles Mock Stock Market data.
// SEC Data is handled by secService.ts

export const getMockStockData = async (ticker: string) => {
    // Fetch live ticker price from backend
    try {
        const resp = await fetch(`http://localhost:8000/ticker-price/${ticker}`);
        if (!resp.ok) throw new Error('Failed to fetch ticker price');
        const data = await resp.json();
        return {
            price: data.price,
            change: data.change,
            volume: data.volume,
            marketCap: data.marketCap
        };
    } catch (e) {
        // fallback to mock if backend fails
        const hash = ticker.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
        const basePrice = (hash % 500) + 50; 
        return {
            price: basePrice + (Math.random() * 10 - 5),
            change: (Math.random() * 8) - 4,
            volume: `${(Math.random() * 50 + 10).toFixed(1)}M`,
            marketCap: `${(Math.random() * 2 + 0.1).toFixed(1)}T`
        };
    }
};

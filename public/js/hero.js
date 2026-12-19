document.addEventListener('DOMContentLoaded', () => {
    
   

    const soundWaves = document.querySelectorAll('.sound-waves span');
    let isListening = true;


    const cards = document.querySelectorAll('.stat-card');
    
    cards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
            card.style.background = `radial-gradient(circle at ${x}px ${y}px, rgba(40,35,25,0.9) 0%, rgba(22,22,22,0.85) 80%)`;
        });
        
     
    });
});
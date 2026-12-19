document.addEventListener("DOMContentLoaded", () => {
  const statCards = document.querySelectorAll(".stat-card");
  const statsSection = document.querySelector(".stats-section");
  let hasAnimated = false;

  function animateNumbers() {
    const numbers = document.querySelectorAll(".stat-number");
    numbers.forEach((num) => {
      const target = parseFloat(num.getAttribute("data-target"));
      const decimals = parseInt(num.getAttribute("data-decimals")) || 0;
      const duration = 2000;
      const startTime = performance.now();

      function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        const easeOutQuad = progress * (2 - progress);
        const currentValue = easeOutQuad * target;

        num.textContent = currentValue.toFixed(decimals);

        if (progress < 1) {
          requestAnimationFrame(update);
        } else {
          num.textContent = target.toFixed(decimals);
        }
      }

      requestAnimationFrame(update);
    });
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !hasAnimated) {
          hasAnimated = true;
          
          statCards.forEach((card, index) => {
            setTimeout(() => {
              card.style.transition = "opacity 0.6s ease, transform 0.6s ease";
              card.classList.add("animate-in");
            }, index * 150);
          });

          animateNumbers();
        }
      });
    },
    { threshold: 0.2 }
  );

  if (statsSection) {
    observer.observe(statsSection);
  }
});


document.addEventListener("DOMContentLoaded", () => {
  const accordionItems = document.querySelectorAll(".accordion-item");

  accordionItems.forEach((item) => {
    const header = item.querySelector(".accordion-header");
    const content = item.querySelector(".accordion-content");

    header.addEventListener("click", () => {
      const isActive = item.classList.contains("active");

      accordionItems.forEach((otherItem) => {
        otherItem.classList.remove("active");
        const otherContent = otherItem.querySelector(".accordion-content");
        otherContent.style.maxHeight = null;
      });

      if (!isActive) {
        item.classList.add("active");
        content.style.maxHeight = content.scrollHeight + "px";
      }
    });
  });
});
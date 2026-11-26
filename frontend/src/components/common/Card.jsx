const Card = ({ children, className = '', ...props }) => {
  return (
    <div
      className={`bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-150 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export default Card;
